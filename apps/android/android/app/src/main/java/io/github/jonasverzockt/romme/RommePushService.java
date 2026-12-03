package io.github.jonasverzockt.romme;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;
import org.unifiedpush.android.connector.FailedReason;
import org.unifiedpush.android.connector.PushService;
import org.unifiedpush.android.connector.data.PublicKeySet;
import org.unifiedpush.android.connector.data.PushEndpoint;
import org.unifiedpush.android.connector.data.PushMessage;

/**
 * Receives UnifiedPush events (phase 3.4). The message holds only the kind,
 * the table and a name; the text is written here in the device language.
 * No Firebase: the user's distributor app (e.g. ntfy) delivers the messages.
 */
public class RommePushService extends PushService {
    static final String PREFS = "romme_push";
    static final String CHANNEL = "romme";

    @Override
    public void onNewEndpoint(@NonNull PushEndpoint endpoint, @NonNull String instance) {
        PublicKeySet keys = endpoint.getPubKeySet();
        SharedPreferences.Editor e = getSharedPreferences(PREFS, MODE_PRIVATE).edit();
        e.putString("endpoint", endpoint.getUrl());
        e.putString("p256dh", keys != null ? keys.getPubKey() : null);
        e.putString("auth", keys != null ? keys.getAuth() : null);
        e.remove("error");
        e.apply();
        RommePushPlugin.endpointChanged(this);
    }

    @Override
    public void onMessage(@NonNull PushMessage message, @NonNull String instance) {
        if (!message.getDecrypted()) return;
        try {
            JSONObject data = new JSONObject(new String(message.getContent(), StandardCharsets.UTF_8));
            String kind = data.optString("kind");
            String tableId = data.optString("tableId");
            String name = data.optString("name");
            if (name.length() > 40) name = name.substring(0, 40);
            String text = text(kind, name);
            if (text == null) return;
            show(this, tableId, text);
        } catch (Exception ignored) {
            // Not ours or broken: drop it.
        }
    }

    @Override
    public void onRegistrationFailed(@NonNull FailedReason reason, @NonNull String instance) {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("endpoint").putString("error", reason.name()).apply();
        RommePushPlugin.endpointChanged(this);
    }

    @Override
    public void onUnregistered(@NonNull String instance) {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("endpoint").remove("p256dh").remove("auth").apply();
        RommePushPlugin.endpointChanged(this);
    }

    static String text(String kind, String n) {
        boolean de = Locale.getDefault().getLanguage().equals("de");
        switch (kind) {
            case "turn": return de ? "Du bist am Zug (Tisch von " + n + ")" : "It's your turn (" + n + "'s table)";
            case "started": return de ? "Die Partie hat begonnen (Tisch von " + n + ")" : "The game has started (" + n + "'s table)";
            case "finished": return de ? "Die Partie ist zu Ende (Tisch von " + n + ")" : "The game is over (" + n + "'s table)";
            case "warn": return de ? "Nur noch 1 Stunde für deinen Zug (Tisch von " + n + ")" : "Only 1 hour left for your turn (" + n + "'s table)";
            case "invite": return de ? n + " lädt dich an den Tisch ein" : n + " invites you to their table";
            case "match": return de ? "Partie gefunden – jetzt annehmen" : "Game found – accept it now";
            default: return null;
        }
    }

    static void show(Context ctx, String tableId, String text) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        boolean de = Locale.getDefault().getLanguage().equals("de");
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, de ? "Online-Partien" : "Online games", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra(RommePushPlugin.EXTRA_TABLE, tableId);
        PendingIntent pi = PendingIntent.getActivity(
            ctx, tableId.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Rommé")
            .setContentText(text)
            .setAutoCancel(true)
            .setContentIntent(pi);
        nm.notify(tableId.hashCode(), b.build());
    }
}
