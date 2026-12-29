# Windows app

Opens the booking tool in its own window. It needs Microsoft Edge, which comes with Windows, or Brave.

> The file here, `RailSeatHelper.exe`, was built before the product was renamed. It is version 1.6.0, still shows
> the name Rail Seat Helper and the old look, and cannot connect to the website. To get a RailPilot build, run
> `python windows_app/build_windows_exe.py` in `bdrailway_bot` on Windows. It writes `RailPilot.exe` here.

## Start it

1. Double-click `RailSeatHelper.exe`. You can copy it anywhere, and it needs no installing.
2. If Windows says it protected your PC, that is because the file isn't signed by a known company.
   Press **More info**, then **Run anyway**, only if this is the copy from this folder.
3. Follow [Set up a booking](../README.md#set-up-a-booking-in-the-extension-or-apps).

## Before the opening

- Leave the app's windows open and the PC plugged in. It keeps the PC awake overnight once a booking is ready,
  but closing a laptop's lid can still put it to sleep.
- In Windows **Settings > System > Notifications**, allow notifications for Edge (or Brave) and turn off Do not disturb.

## Good to know

- It uses its own browser profile, separate from your normal Edge, so you sign in to the railway site once inside the app.
- Your trips and saved sign-in are kept in `%LOCALAPPDATA%\RailSeatHelper`. Delete that folder to remove everything.
- To update, close the app and replace the `.exe`. Your settings stay.
