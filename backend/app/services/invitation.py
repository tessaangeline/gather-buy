import secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.models.user import User, UserRole
from app.models.invitation_token import InvitationToken

from app.repositories.user import (
    get_user_by_email,
    get_suppliers,
    create_user_without_commit,
    get_user_by_id,
)

from app.repositories.community import get_community_by_id
from app.repositories.invitation import (
    create_invitation,
    revoke_pending_invitations,
    get_invitation_by_hash,
)


from app.core.security import (
    hash_password,
    generate_invitation_token,
    hash_invitation_token,
)

from app.core.config import settings
from app.services.email import send_email

from app.services.user import (
    ROLE_PERMISSIONS,
    SupplierAlreadyExistsError,
)

async def invite_user(
    db: Session,
    current_user: User,
    full_name: str,
    email: str,
    role: UserRole,
    community_id: int | None = None,
    flat_number: str | None = None,
):
    email = email.strip().lower()

    # 1. Validate role permissions
    allowed_roles = ROLE_PERMISSIONS.get(current_user.role, set())

    if role not in allowed_roles:
        raise PermissionError(
            "You are not authorized to create this account type"
        )

    # 2. Check duplicate email
    if get_user_by_email(db, email):
        raise ValueError("Email already registered")

    # 3. Validate supplier restriction
    if role == UserRole.SUPPLIER and get_suppliers(db):
        raise SupplierAlreadyExistsError(
            "A supplier account already exists."
        )

    # 4. Assign community
    assigned_community_id = None

    if current_user.role == UserRole.SUPER_ADMIN:
        if role == UserRole.APARTMENT_ADMIN:
            if community_id is None:
                raise ValueError("Community ID is required")

            community = get_community_by_id(db, community_id)

            if not community:
                raise ValueError("Community does not exist")

            assigned_community_id = community.id

        elif role == UserRole.SUPPLIER:
            if community_id is not None or flat_number is not None:
                raise ValueError(
                    "Supplier cannot be assigned to a community or flat"
                )

    elif current_user.role == UserRole.APARTMENT_ADMIN:
        if current_user.community_id is None:
            raise ValueError(
                "Apartment Admin is not assigned to a community"
            )

        if not flat_number or not flat_number.strip():
            raise ValueError("Flat number is required")

        assigned_community_id = current_user.community_id
        flat_number = flat_number.strip()

    # 5. Prepare pending user
    raw_token = generate_invitation_token()

    user_data = {
        "full_name": full_name.strip(),
        "email": email,
        "password_hash": hash_password(secrets.token_urlsafe(32)),
        "role": role,
        "community_id": assigned_community_id,
        "flat_number": flat_number if role == UserRole.RESIDENT else None,
        "wallet_balance": (
            Decimal("1000.00")
            if role == UserRole.RESIDENT
            else None
        ),
        "is_active": True,
        "is_verified": False,
    }

    try:
        # 6. Create user and invitation in one transaction
        user = create_user_without_commit(db, user_data)

        revoke_pending_invitations(db, user.id)

        invitation = create_invitation(
            db=db,
            user_id=user.id,
            token_hash=hash_invitation_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        )

        db.commit()

    except Exception:
        db.rollback()
        raise

    # 7. Send invitation email
    invitation_link = (
        f"{settings.FRONTEND_URL}/set-password?token={raw_token}"
    )

    html_content = f"""
    <h2>Welcome to GatherBuy!</h2>
    <p>Hello {user.full_name},</p>
    <p>Your account has been created. Set your password using the link below:</p>
    <p><a href="{invitation_link}">Set Your Password</a></p>
    <p>This link expires in 24 hours and can only be used once.</p>
    """

    try:
        await send_email(
            to_email=user.email,
            subject="Set up your GatherBuy account",
            html_content=html_content,
        )

    except Exception:
        invitation.expires_at = datetime.now(timezone.utc)
        db.commit()
        raise ValueError(
            "Account was created, but the invitation email could not be sent. Please resend it."
        )

    return user

def set_invitation_password(
    db: Session,
    token: str,
    new_password: str,
):
    # 1. Hash the received token
    token_hash = hash_invitation_token(token)

    # 2. Find the invitation
    invitation = get_invitation_by_hash(db, token_hash)

    if not invitation:
        raise ValueError("Invalid invitation link.")

    # 3. Check whether it was already used
    if invitation.used_at is not None:
        raise ValueError("This invitation link has already been used.")

    # 4. Check expiry
    now = datetime.now(timezone.utc)

    if invitation.expires_at <= now:
        raise ValueError("This invitation link has expired.")

    # 5. Find the associated user
    from app.repositories.user import get_user_by_id

    user = get_user_by_id(db, invitation.user_id)

    if not user:
        raise ValueError("User account not found.")

    if not user.is_active:
        raise ValueError("This account has been deactivated.")

    if user.is_verified:
        raise ValueError("This account has already been verified.")

    # 6. Set the new password
    user.password_hash = hash_password(new_password)

    # 7. Verify the account and consume the invitation
    user.is_verified = True
    invitation.used_at = now

    # 8. Save everything together
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    return user

async def resend_invitation(
    db: Session,
    current_user: User,
    user_id: int,
):
    # 1. Find the user
    target_user = get_user_by_id(db, user_id)

    if not target_user:
        raise LookupError("User not found")

    # 2. Check permissions
    if current_user.role == UserRole.SUPER_ADMIN:
        if target_user.role not in {
            UserRole.APARTMENT_ADMIN,
            UserRole.SUPPLIER,
        }:
            raise PermissionError(
                "Super Admin can only manage Apartment Admins and Suppliers"
            )

    elif current_user.role == UserRole.APARTMENT_ADMIN:
        if target_user.role != UserRole.RESIDENT:
            raise PermissionError(
                "Apartment Admin can only manage Residents"
            )

        if target_user.community_id != current_user.community_id:
            raise PermissionError(
                "You can only manage Residents in your own community"
            )

    else:
        raise PermissionError("You are not authorized to resend invitations")

    # 3. Check account status
    if not target_user.is_active:
        raise ValueError("This account is deactivated")

    if target_user.is_verified:
        raise ValueError("This account is already verified")

    # 4. Generate a fresh invitation
    raw_token = generate_invitation_token()

    try:
        revoke_pending_invitations(db, target_user.id)

        invitation = create_invitation(
            db=db,
            user_id=target_user.id,
            token_hash=hash_invitation_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        )

        db.commit()

    except Exception:
        db.rollback()
        raise

    # 5. Send the new invitation email
    invitation_link = (
        f"{settings.FRONTEND_URL}/set-password?token={raw_token}"
    )

    html_content = f"""
    <h2>GatherBuy Account Invitation</h2>
    <p>Hello {target_user.full_name},</p>
    <p>Please use the link below to set your GatherBuy password:</p>
    <a href="{invitation_link}">Set Your Password</a>
    <p>This link expires in 24 hours.</p>
    """

    try:
        await send_email(
            to_email=target_user.email,
            subject="Your GatherBuy invitation",
            html_content=html_content,
        )

    except Exception:
        invitation.expires_at = datetime.now(timezone.utc)
        db.commit()
        raise ValueError("Unable to send invitation email. Please try again.")

    return target_user