
import asyncio

from app.services.email import send_email


async def main():
    response = await send_email(
        to_email="angelinetessa26@gmail.com",
        subject="GatherBuy Email Test",
        html_content="""
            <h1>Hello!</h1>
            <p>This is a test email from GatherBuy.</p>
        """
    )

    print("Email sent successfully!")
    print("Response:", response)


asyncio.run(main())
