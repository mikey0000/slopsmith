; Inno Setup script for the Slopsmith Windows installer.
; Compiled by the release workflow as:
;   ISCC.exe /DAppVersion=<version> /DBundleDir=<abs path to bundle> ^
;            /DOutputDir=<abs path> packaging\windows\installer.iss
; BundleDir is the portable bundle produced by packaging/build.py
; (Slopsmith.exe + resources\...).

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef BundleDir
  #error Pass /DBundleDir=<path to the built bundle>
#endif
#ifndef OutputDir
  #define OutputDir "."
#endif

[Setup]
AppId={{6E4B1E7A-52D1-4C43-9E0D-B70A4C1A5B6F}
AppName=Slopsmith
AppVersion={#AppVersion}
AppPublisher=Slopsmith contributors
AppPublisherURL=https://github.com/mikey0000/slopsmith
DefaultDirName={autopf}\Slopsmith
DefaultGroupName=Slopsmith
DisableProgramGroupPage=yes
OutputDir={#OutputDir}
OutputBaseFilename=Slopsmith-Setup-{#AppVersion}
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
Compression=lzma2
SolidCompression=yes
LicenseFile={#BundleDir}\LICENSE.txt
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
WizardStyle=modern
UninstallDisplayIcon={app}\Slopsmith.exe

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked

[Files]
Source: "{#BundleDir}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Slopsmith"; Filename: "{app}\Slopsmith.exe"
Name: "{autodesktop}\Slopsmith"; Filename: "{app}\Slopsmith.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Slopsmith.exe"; Description: "Start Slopsmith now"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Compiled bytecode written at runtime next to the app files (when the
; install dir is user-writable, e.g. per-user installs).
Type: filesandordirs; Name: "{app}\resources\slopsmith\__pycache__"
