import resend
from app.core.config import settings

resend.api_key = settings.RESEND_API_KEY


async def send_email(to_email: str, subject: str, html_content: str):
    params = {
        "from": "GatherBuy <onboarding@resend.dev>",
        "to": [to_email],
        "subject": subject,
        "html": html_content,
    }

    try:
        response = await resend.Emails.send_async(params)
        print("Resend response:", response)
        return response

    except Exception as error:
        print("RESEND EMAIL ERROR:", repr(error))
        raise