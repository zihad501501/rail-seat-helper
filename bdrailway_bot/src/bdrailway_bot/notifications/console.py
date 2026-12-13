from rich.console import Console
from rich.panel import Panel
from rich.table import Table


class ConsoleNotifier:
    def __init__(self):
        self.console = Console()

    def notify_search_start(self, from_st: str, to_st: str, date: str, cls: str):
        self.console.print(
            f"[bold cyan]Searching trains from {from_st} to {to_st} "
            f"on {date} (Class: {cls})[/bold cyan]"
        )

    def notify_no_seats(self):
        self.console.print("[yellow]No matching seats found. Waiting...[/yellow]")

    def notify_match_found(self, train_name: str, cls: str, seats: int):
        self.console.print(
            Panel.fit(
                "[bold green]Match Found![/bold green]\n"
                f"Train: {train_name}\nClass: {cls}\nSeats: {seats}",
                title="Success",
            )
        )

    def notify_booking_start(self):
        self.console.print("[bold blue]Starting booking process...[/bold blue]")

    def notify_captcha_required(self):
        self.console.print(
            Panel.fit(
                "[bold red]CAPTCHA Required![/bold red]\nPlease complete CAPTCHA in browser.",
                border_style="red",
            )
        )

    def notify_otp_required(self):
        self.console.print(
            Panel.fit(
                "[bold red]OTP Required![/bold red]\nPlease enter OTP in browser.",
                border_style="red",
            )
        )

    def notify_payment_required(self):
        self.console.print(
            Panel.fit(
                "[bold red]Payment Required![/bold red]\nPlease complete payment in browser.",
                border_style="red",
            )
        )

    def notify_success(self, reference: str):
        self.console.print(
            Panel.fit(
                f"[bold green]Booking Successful![/bold green]\nReference: {reference}",
                border_style="green",
            )
        )

    def notify_failure(self, reason: str):
        self.console.print(
            Panel.fit(f"[bold red]Booking Failed![/bold red]\nReason: {reason}", border_style="red")
        )

    def notify_rate_limited(self, wait: int):
        self.console.print(f"[bold yellow]Rate limited. Waiting {wait} seconds...[/bold yellow]")

    def show_status_table(self, state: str, journey: str, train: str):
        table = Table(title="Current Status")
        table.add_column("State", style="cyan")
        table.add_column("Journey", style="magenta")
        table.add_column("Train", style="green")

        table.add_row(state, journey, train)
        self.console.print(table)
