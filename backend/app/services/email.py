
import resend

from app.core.config import settings


# Configure Resend with our API key
resend.api_key = settings.RESEND_API_KEY


async def send_email(
    to_email: str,
    subject: str,
    html_content: str
):
    """
    Sends an email using Resend.
    """

    params = {
        "from": "GatherBuy <onboarding@resend.dev>",
        "to": [to_email],
        "subject": subject,
        "html": html_content,
    }

    response = await resend.Emails.send_async(params)

    return response
