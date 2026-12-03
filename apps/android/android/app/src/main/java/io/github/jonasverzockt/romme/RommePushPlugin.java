package io.github.jonasverzockt.romme;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.List;
import org.unifiedpush.android.connector.UnifiedPush;

/**
 * UnifiedPush for the app (phase 3.4): picks the user's distributor (e.g. ntfy),
 * registers with the server's VAPID key and hands the endpoint and Web Push
 * keys to the web layer, which sends them to the server.
 */
@CapacitorPlugin(
    name = "RommePush",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class RommePushPlugin extends Plugin {
    static final String EXTRA_TABLE = "romme_table";
    private static RommePushPlugin current;
    private static String openTable;
    private PluginCall waiting;

    @Override
    public void load() {
        current = this;
        remember(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        remember(intent);
    }

    private static void remember(Intent intent) {
        if (intent != null && intent.hasExtra(EXTRA_TABLE)) {
            openTable = intent.getStringExtra(EXTRA_TABLE);
            intent.removeExtra(EXTRA_TABLE);
        }
    }

    @PluginMethod
    public void register(PluginCall call) {
        if (getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        }
        doRegister(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("denied", "denied");
            return;
        }
        doRegister(call);
    }

    private void doRegister(PluginCall call) {
        String vapid = call.getString("vapid");
        Context ctx = getContext();
        List<String> distributors = UnifiedPush.getDistributors(ctx);
        if (distributors.isEmpty()) {
            call.reject("no_distributor", "no_distributor");
            return;
        }
        if (UnifiedPush.getAckDistributor(ctx) == null) UnifiedPush.saveDistributor(ctx, distributors.get(0));
        SharedPreferences p = ctx.getSharedPreferences(RommePushService.PREFS, Context.MODE_PRIVATE);
        if (p.getString("endpoint", null) != null && vapid != null && vapid.equals(p.getString("vapid", null))) {
            call.resolve(result(p));
            return;
        }
        p.edit().putString("vapid", vapid).remove("endpoint").apply();
        call.setKeepAlive(true);
        waiting = call;
        try {
            UnifiedPush.register(ctx, "default", "Rommé", vapid);
        } catch (Exception e) {
            waiting = null;
            call.setKeepAlive(false);
            call.reject("unsupported", "unsupported");
        }
    }

    /** Called by the service when the distributor answered. */
    static void endpointChanged(Context ctx) {
        RommePushPlugin plugin = current;
        if (plugin == null || plugin.waiting == null) return;
        PluginCall call = plugin.waiting;
        plugin.waiting = null;
        SharedPreferences p = ctx.getSharedPreferences(RommePushService.PREFS, Context.MODE_PRIVATE);
        if (p.getString("endpoint", null) == null || p.getString("p256dh", null) == null) {
            call.reject("unsupported", "unsupported");
        } else {
            call.resolve(result(p));
        }
        call.setKeepAlive(false);
    }

    private static JSObject result(SharedPreferences p) {
        JSObject r = new JSObject();
        r.put("endpoint", p.getString("endpoint", null));
        r.put("p256dh", p.getString("p256dh", null));
        r.put("auth", p.getString("auth", null));
        return r;
    }

    @PluginMethod
    public void unregister(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences p = ctx.getSharedPreferences(RommePushService.PREFS, Context.MODE_PRIVATE);
        String endpoint = p.getString("endpoint", null);
        UnifiedPush.unregister(ctx, "default");
        p.edit().clear().apply();
        JSObject r = new JSObject();
        r.put("endpoint", endpoint);
        call.resolve(r);
    }

    @PluginMethod
    public void takeOpenTable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("tableId", openTable);
        openTable = null;
        call.resolve(r);
    }
}
