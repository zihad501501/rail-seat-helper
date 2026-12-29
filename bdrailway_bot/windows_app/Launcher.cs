// Opens RailPilot as its own app: the extension, inside a separate Edge (or Brave) profile.
// The railway site runs in an ordinary browser window, so sign-in, security checks and payment work as usual.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("RailPilot")]
[assembly: AssemblyProduct("RailPilot")]
[assembly: AssemblyVersion("1.7.0.0")]

internal static class Launcher
{
    private const string ExtensionId = "dbalinhpfilnkpicmiphbbdffdfejcoa"; // Comes from KEY in build_windows_exe.py.

    [STAThread]
    private static int Main()
    {
        try
        {
            string browser = FindBrowser();
            if (browser == null)
            {
                Say("RailPilot needs Microsoft Edge or Brave. Install one of them, then open this again.");
                return 1;
            }
            // The folder keeps its first name, so trips and sign-ins from earlier versions are still found.
            string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RailSeatHelper");
            string extension = Path.Combine(home, "extension");
            Unpack(extension);
            string[] options =
            {
                "--user-data-dir=" + Path.Combine(home, "browser"),
                "--load-extension=" + extension,
                "--app=chrome-extension://" + ExtensionId + "/src/popup.html",
                "--window-size=500,900",
                "--no-first-run",
                "--no-default-browser-check",
                // Edge would otherwise sign this profile in to the Windows account and copy browsing data into it.
                "--allow-browser-signin=false",
                "--disable-sync",
                "--disable-background-mode", // Closing every window really closes it.
                // Keeps the countdown exact while another window covers the railway page.
                "--disable-background-timer-throttling",
                "--disable-backgrounding-occluded-windows",
                "--disable-renderer-backgrounding",
            };
            Process.Start(new ProcessStartInfo(browser, string.Join(" ", options.Select(o => "\"" + o + "\""))) { UseShellExecute = false });
            return 0;
        }
        catch (Exception error)
        {
            Say("RailPilot could not start.\n\n" + error.Message);
            return 1;
        }
    }

    private static string FindBrowser()
    {
        string[] roots =
        {
            Environment.GetEnvironmentVariable("ProgramFiles(x86)"),
            Environment.GetEnvironmentVariable("ProgramFiles"),
            Environment.GetEnvironmentVariable("LOCALAPPDATA"),
        };
        string[] apps = { @"Microsoft\Edge\Application\msedge.exe", @"BraveSoftware\Brave-Browser\Application\brave.exe" };
        return apps.SelectMany(app => roots.Where(r => !string.IsNullOrEmpty(r)).Select(r => Path.Combine(r, app))).FirstOrDefault(File.Exists);
    }

    private static void Unpack(string folder)
    {
        using (Stream data = Assembly.GetExecutingAssembly().GetManifestResourceStream("extension.zip"))
        using (ZipArchive zip = new ZipArchive(data, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry entry in zip.Entries)
            {
                string path = Path.Combine(folder, entry.FullName.Replace('/', '\\'));
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using (Stream from = entry.Open())
                using (Stream to = File.Create(path)) from.CopyTo(to);
            }
        }
    }

    private static void Say(string text)
    {
        MessageBox.Show(text, "RailPilot", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }
}
