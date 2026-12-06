"""Adds the native screen-sharing code to the generated Android project (run by the Android workflow)."""
import glob, os, shutil, sys

src = os.path.dirname(os.path.abspath(__file__))
main = 'android/app/src/main'
pkg_dir = os.path.join(main, 'java/com/teenz/chatroom')
os.makedirs(pkg_dir, exist_ok=True)
for f in glob.glob(os.path.join(src, '*.java')):
    shutil.copy(f, os.path.join(pkg_dir, os.path.basename(f)))

# MainActivity: register the plugin
cands = glob.glob(os.path.join(main, 'java/**/MainActivity.java'), recursive=True)
if not cands:
    sys.exit('MainActivity.java not found')
with open(cands[0], 'w') as f:
    f.write('''package com.teenz.chatroom;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ScreenSharePlugin.class);
        registerPlugin(SpeakPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
''')

# Manifest: permissions + the capture service
mp = os.path.join(main, 'AndroidManifest.xml')
s = open(mp).read()
perms = ''
for p in ('android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION'):
    if p not in s:
        perms += '    <uses-permission android:name="%s" />\n' % p
if perms:
    s = s.replace('<application', perms + '    <application', 1)
if 'ScreenShareService' not in s:
    s = s.replace('</application>', '    <service android:name=".ScreenShareService" android:exported="false" android:foregroundServiceType="mediaProjection" />\n    </application>', 1)
open(mp, 'w').write(s)
print('native screen sharing added')
