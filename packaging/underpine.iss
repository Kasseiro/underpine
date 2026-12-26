; Makes the installer for Windows with Inno Setup. scripts/package.ts passes Version, Source and Output.
[Setup]
AppId={{6B0B6C0E-4E0B-4B8E-9E5A-6E0C1F2D7A41}
AppName=Underpine
AppVersion={#Version}
AppPublisher=Underpine
AppPublisherURL=https://github.com/Kasseiro/underpine
DefaultDirName={autopf}\Underpine
DisableProgramGroupPage=yes
; For the current user only, so no administrator is needed.
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
LicenseFile={#Source}\LICENSE
SetupIconFile={#Source}\underpine.ico
UninstallDisplayIcon={app}\underpine.ico
OutputDir={#Output}
OutputBaseFilename=Underpine-{#Version}-windows-setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[InstallDelete]
Type: filesandordirs; Name: "{app}\app"

[Files]
Source: "{#Source}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Tasks]
Name: desktopicon; Description: "Put an icon on the desktop"

[Icons]
Name: "{autoprograms}\Underpine"; Filename: "{app}\Underpine.exe"; Parameters: """{app}\app\server\index.js"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\underpine.ico"
Name: "{autodesktop}\Underpine"; Filename: "{app}\Underpine.exe"; Parameters: """{app}\app\server\index.js"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\underpine.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\Underpine.exe"; Parameters: """{app}\app\server\index.js"" --open"; WorkingDir: "{app}"; Description: "Open Underpine"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\Underpine.exe"; Parameters: """{app}\app\server\index.js"" --quit"; RunOnceId: "Quit"

[Code]
// A running program cannot be replaced, so an older Underpine has to quit first.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var Code: Integer;
begin
  if FileExists(ExpandConstant('{app}\app\server\index.js')) then
    Exec(ExpandConstant('{app}\Underpine.exe'), ExpandConstant('"{app}\app\server\index.js" --quit'), '', SW_HIDE, ewWaitUntilTerminated, Code);
  Result := '';
end;
