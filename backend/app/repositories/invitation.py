from sqlalchemy.orm import Session
from app.models.invitation_token import InvitationToken
from datetime import datetime, timezone

def create_invitation(
    db: Session,
    user_id: int,
    token_hash: str,
    expires_at
):
    invitation = InvitationToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at
    )

    db.add(invitation)
    db.flush()

    return invitation


def get_invitation_by_hash(
    db: Session,
    token_hash: str
):
    return (
        db.query(InvitationToken)
        .filter(InvitationToken.token_hash == token_hash)
        .with_for_update()
        .first()
    )

def revoke_pending_invitations(db: Session, user_id: int):
    invitations = (
        db.query(InvitationToken)
        .filter(
            InvitationToken.user_id == user_id,
            InvitationToken.used_at.is_(None)
        )
        .all()
    )

    for invitation in invitations:
        invitation.expires_at = datetime.now(timezone.utc)