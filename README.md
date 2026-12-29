# Rail Seat Helper

Holds train seats on [eticket.railway.gov.bd](https://eticket.railway.gov.bd) for you when tickets open.
You set up the trip early. It signs in, searches at the opening time, picks the seats and stops for you to pay.
It is unofficial, for personal use with your own railway account.

## Pick one

| For | Open this | How to install |
|---|---|---|
| Android phone | `android_app/RailSeatHelper.apk` | [android_app/README.md](android_app/README.md) |
| Windows PC | `windows_app/RailSeatHelper.exe` | [windows_app/README.md](windows_app/README.md) |
| Chrome, Brave or Edge | `extension/chrome`, `brave` or `edge` | [extension/README.md](extension/README.md) |

The apps and the extension have the same screens and do the same job. Use only one for a booking. Two at once can sign each other
out or make the railway site ask you to slow down.

## The website

[web/](web/README.md) is a website in English and বাংলা for planning trips, choosing seats, practising and following a
booking. It can't reach the railway by itself: the extension (1.7.0 or later) or the Python agent does the booking on your
own computer. In the extension, press **Connect this website** while the site is open.

- [Put it online](DEPLOYMENT_GUIDE.md) and [how it is built](ARCHITECTURE.md)
- [What it can and can't do](FEATURES_AND_LIMITATIONS.md)
- [Test report](TEST_REPORT.md) and [security report](SECURITY_AUDIT_REPORT.md)

## Set up a booking

1. Open **Early login & auto-checkout**. Type your railway phone number and password, then press
   **Save for early login**. You can skip this and sign in on the railway page yourself.
2. Choose **From**, **To**, the **Journey date** and the time **Tickets open at**. Tickets open 10 days ahead.
3. Press the trains in the order you want them, then the classes. No train pressed means any train will do.
4. Choose how many seats, up to 4.
5. Press **Show seat plan** to see the real coaches and press the seats you want. Choose a few extra as
   backups. If your seats are gone, it takes the nearest free ones.
6. Press **Test** beside **Alert me when it is time to pay**, and check that you hear and see the alert.
7. Press **Get ready for opening**. If the date is already on sale, the button says **Look for seats now**.

Do this at least 15 minutes before the opening.

## At the opening

- It checks that you are signed in, then searches at the opening time by the railway's own clock.
- When seats are held you get a loud alert: **Seats held. Time for payment**. Press **Open and pay**.
- Check the train, date and seats. Enter the OTP from the railway, then pay. The site holds seats for a short time only.
- If the site shows "Verify you are human", it alerts you and waits. Tick the box yourself and it carries on.

## Good to know

- Nothing can promise a seat. The railway site takes about 5 to 7 seconds to answer a search, and many people search at once.
- It never enters an OTP or payment details, never gets around a security check, and uses one account.
- The saved password on a computer is scrambled, but anyone who can use your Windows account could get it back.
  On Android it is locked with the phone's own key store. Press **Clear** to remove it.
- **Sold out?** **Look for other tickets** checks longer tickets and two joined tickets on the same trains.

## For changing the code

The apps and the extension are made from [bdrailway_bot/](bdrailway_bot/README.md). The three folders in the table hold
only finished copies, so changes made there are lost at the next build.
