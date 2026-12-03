package io.github.jonasverzockt.romme;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Switch from the launch (splash) theme to the app theme *before* the
        // window decor is created. The launch theme inherits
        // Theme.DeviceDefault.DayNight on Android 12+, which has an action bar.
        setTheme(R.style.AppTheme_NoActionBar);
        // Own plugin: UnifiedPush notifications (phase 3.4).
        registerPlugin(RommePushPlugin.class);
        // Own plugin: alert tones and vibration with transient audio focus (3.5.6).
        registerPlugin(RommeAlertPlugin.class);
        // Edge-to-edge display, as recommended by the Capacitor SystemBars docs.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
    }
}
