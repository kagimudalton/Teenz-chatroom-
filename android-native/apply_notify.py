"""Adds notifications that show the real message text while the app is closed.
Safe by design: if anything is missing it changes nothing, and `--undo` puts everything back
(the workflow uses that to still produce an app if this part ever fails to compile)."""
import glob, os, shutil, sys

src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notify')
main = 'android/app/src/main'
pkg_dir = os.path.join(main, 'java/com/teenz/chatroom')
backup = 'android/.notify-backup'
mp = os.path.join(main, 'AndroidManifest.xml')
gp = 'android/app/build.gradle'
JAVA = ['NotifyCrypto.java', 'NotifyStore.java', 'NotifyKeysPlugin.java', 'TeenzMessagingService.java', 'AlarmReceiver.java', 'CallDeclineReceiver.java', 'WalkLocationService.java', 'NetworkReceiver.java']

def main_activity():
    c = glob.glob(os.path.join(main, 'java/**/MainActivity.java'), recursive=True)
    return c[0] if c else None

if '--undo' in sys.argv:
    for name, dest in (('MainActivity.java', main_activity()), ('AndroidManifest.xml', mp), ('build.gradle', gp)):
        b = os.path.join(backup, name)
        if os.path.exists(b) and dest:
            shutil.copy(b, dest)
    for j in JAVA:
        p = os.path.join(pkg_dir, j)
        if os.path.exists(p):
            os.remove(p)
    print('notification module removed')
    sys.exit(0)

svc = glob.glob('node_modules/@capacitor/push-notifications/android/src/main/java/**/MessagingService.java', recursive=True)
if not svc:
    sys.exit('push plugin MessagingService.java not found: skipping the notification module')
code = open(svc[0]).read()
if 'extends FirebaseMessagingService' not in code or 'public class MessagingService' not in code:
    sys.exit('push plugin MessagingService has an unexpected shape: skipping the notification module')
if not main_activity() or not os.path.exists(mp):
    sys.exit('android project not ready')

os.makedirs(backup, exist_ok=True)
shutil.copy(main_activity(), os.path.join(backup, 'MainActivity.java'))
shutil.copy(mp, os.path.join(backup, 'AndroidManifest.xml'))
shutil.copy(gp, os.path.join(backup, 'build.gradle'))
for j in JAVA:
    shutil.copy(os.path.join(src, j), os.path.join(pkg_dir, j))

ma = open(main_activity()).read()
if 'NotifyKeysPlugin' not in ma:
    ma = ma.replace('registerPlugin(SpeakPlugin.class);', 'registerPlugin(SpeakPlugin.class);\n        registerPlugin(NotifyKeysPlugin.class);', 1)
    # calls that ring the phone may open over the lock screen (nothing else does)
    ma = ma.replace('super.onCreate(savedInstanceState);', 'super.onCreate(savedInstanceState);\n        NotifyKeysPlugin.lockscreen(this, getIntent());', 1)
    last = ma.rindex('}')
    ma = ma[:last] + '''
    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        NotifyKeysPlugin.lockscreen(this, intent);
    }
}
'''
    open(main_activity(), 'w').write(ma)

s = open(mp).read()
for perm in ('android.permission.USE_FULL_SCREEN_INTENT', 'android.permission.VIBRATE', 'android.permission.WAKE_LOCK', 'android.permission.POST_NOTIFICATIONS', 'android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_LOCATION', 'android.permission.ACCESS_NETWORK_STATE'):
    if perm not in s:
        s = s.replace('<application', '    <uses-permission android:name="%s" />\n    <application' % perm, 1)
if 'xmlns:tools=' not in s:
    s = s.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ', 1)
if 'TeenzMessagingService' not in s:
    s = s.replace('</application>',
        '    <service android:name="com.capacitorjs.plugins.pushnotifications.MessagingService" tools:node="remove" />\n'
        '    <service android:name=".TeenzMessagingService" android:exported="false">\n'
        '        <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>\n'
        '    </service>\n    </application>', 1)
if 'AlarmReceiver' not in s:
    s = s.replace('</application>', '    <receiver android:name=".AlarmReceiver" android:exported="false" />\n    </application>', 1)
if 'CallDeclineReceiver' not in s:
    s = s.replace('</application>', '    <receiver android:name=".CallDeclineReceiver" android:exported="false" />\n    </application>', 1)
if 'NetworkReceiver' not in s:
    s = s.replace('</application>', '    <receiver android:name=".NetworkReceiver" android:exported="false" />\n    </application>', 1)
if 'WalkLocationService' not in s:
    s = s.replace('</application>', '    <service android:name=".WalkLocationService" android:exported="false" android:foregroundServiceType="location" />\n    </application>', 1)
open(mp, 'w').write(s)
# the app itself must be able to see Firebase Messaging (the push plugin keeps it private to itself)
g = open(gp).read()
if 'teenz-notify' not in g:
    g = g.replace('dependencies {', "dependencies {\n    // teenz-notify\n    implementation platform('com.google.firebase:firebase-bom:33.7.0')\n    implementation 'com.google.firebase:firebase-messaging'", 1)
    open(gp, 'w').write(g)
print('notification module added')
