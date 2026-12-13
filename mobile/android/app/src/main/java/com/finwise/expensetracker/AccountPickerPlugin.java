package com.finwise.expensetracker;

import android.accounts.AccountManager;
import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens the system Google account chooser so first-launch setup can default to the
 * Play Store account email. The chooser needs no runtime permission.
 */
@CapacitorPlugin(name = "AccountPicker")
public class AccountPickerPlugin extends Plugin {

    private static final String[] GOOGLE_TYPE = new String[] { "com.google" };

    @PluginMethod
    public void pickGoogleAccount(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = AccountManager.newChooseAccountIntent(null, null, GOOGLE_TYPE, null, null, null, null);
        } else {
            intent = AccountManager.newChooseAccountIntent(null, null, GOOGLE_TYPE, false, null, null, null, null);
        }
        try {
            startActivityForResult(call, intent, "onAccountPicked");
        } catch (Exception e) {
            resolveEmail(call, null);
        }
    }

    @ActivityCallback
    private void onAccountPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String email = null;
        Intent data = result.getData();
        if (result.getResultCode() == Activity.RESULT_OK && data != null) {
            email = data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
        }
        resolveEmail(call, email);
    }

    private void resolveEmail(PluginCall call, String email) {
        JSObject ret = new JSObject();
        ret.put("email", email);
        call.resolve(ret);
    }
}
