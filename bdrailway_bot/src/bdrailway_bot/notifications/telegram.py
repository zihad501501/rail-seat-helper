import httpx

from bdrailway_bot.utils.logging import get_logger


class TelegramNotifier:
    def __init__(self, bot_token: str | None = None, chat_id: str | None = None):
        self.bot_token = bot_token
        self.chat_id = chat_id
        self._enabled = bool(bot_token and chat_id)
        self._logger = get_logger("notifications.telegram")
        self._api_url = (
            f"https://api.telegram.org/bot{self.bot_token}/sendMessage" if self._enabled else ""
        )

    async def send(self, message: str):
        if not self._enabled:
            return

        try:
            async with httpx.AsyncClient() as client:
                payload = {"chat_id": self.chat_id, "text": message, "parse_mode": "Markdown"}
                response = await client.post(self._api_url, json=payload, timeout=10.0)
                response.raise_for_status()
        except Exception as e:
            self._logger.error(f"Failed to send Telegram message: {str(e)}")

    async def notify_match_found(
        self, train: str, cls: str, seats: int, date: str, from_st: str, to_st: str
    ):
        msg = (
            "🚆 *Train Match Found!*\n\n"
            f"*Train:* {train}\n*Route:* {from_st} to {to_st}\n"
            f"*Date:* {date}\n*Class:* {cls}\n*Available Seats:* {seats}\n\n"
            "Starting booking process..."
        )
        await self.send(msg)

    async def notify_checkpoint(self, checkpoint_type: str):
        msg = (
            "⚠️ *Human Action Required!*\n\n"
            f"Checkpoint: *{checkpoint_type}*\nPlease complete the required action."
        )
        await self.send(msg)

    async def notify_success(self, reference: str, train: str, date: str):
        msg = (
            "✅ *Booking Successful!*\n\n"
            f"*Reference:* `{reference}`\n*Train:* {train}\n*Date:* {date}"
        )
        await self.send(msg)

    async def notify_failure(self, reason: str):
        msg = f"❌ *Booking Failed!*\n\n*Reason:* {reason}"
        await self.send(msg)
