package com.finwise.expensetracker;

import android.Manifest;
import android.database.Cursor;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Reads bank SMS from the phone's inbox. Messages stay on the phone; the app only keeps
 * the expense fields it parses out of them.
 */
@CapacitorPlugin(name = "SmsReader", permissions = { @Permission(alias = "sms", strings = { Manifest.permission.READ_SMS }) })
public class SmsReaderPlugin extends Plugin {

    @PluginMethod
    public void readInbox(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("SMS permission not granted", "NO_PERMISSION");
            return;
        }
        long since = call.getLong("since", 0L);
        int limit = call.getInt("limit", 500);
        JSArray messages = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(
                Uri.parse("content://sms/inbox"),
                new String[] { "_id", "address", "body", "date" },
                "date > ?",
                new String[] { String.valueOf(since) },
                "date DESC")) {
            if (c != null) {
                while (c.moveToNext() && messages.length() < limit) {
                    JSObject m = new JSObject();
                    m.put("id", c.getString(0));
                    m.put("sender", c.getString(1));
                    m.put("body", c.getString(2));
                    m.put("date", c.getLong(3));
                    messages.put(m);
                }
            }
        } catch (Exception e) {
            call.reject("Could not read SMS: " + e.getMessage());
            return;
        }
        JSObject ret = new JSObject();
        ret.put("messages", messages);
        call.resolve(ret);
    }
}
