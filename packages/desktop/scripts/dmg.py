# The window of the disk image: Tasweer on the left, Applications on the right, an arrow between them.
# dmgbuild -s dmg.py -D app=<Tasweer.app> Tasweer <image.dmg>
app = defines["app"]  # noqa: F821 (given by dmgbuild)

format = "ULFO"
files = [(app, "Tasweer.app")]
symlinks = {"Applications": "/Applications"}
# No hide_extensions: it writes a mark into the app that breaks its signature. Finder hides ".app" anyway.
icon = app + "/Contents/Resources/electron.icns"
background = "builtin-arrow"
window_rect = ((200, 200), (640, 280))
icon_locations = {"Tasweer.app": (140, 120), "Applications": (500, 120)}
icon_size = 128
text_size = 14
