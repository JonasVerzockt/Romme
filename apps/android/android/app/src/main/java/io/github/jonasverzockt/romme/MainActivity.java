package io.github.jonasverzockt.romme;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Edge-to-edge display, as recommended by the Capacitor SystemBars docs.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
    }
}
