package com.finwise.expensetracker;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Reads the text on a bill photo with ML Kit, fully on the phone (no network, no API key).
 * Returns the text row by row: words at the same height are joined, so "TOTAL" and its amount
 * end up on one line even when ML Kit sees them as separate blocks.
 */
@CapacitorPlugin(name = "ReceiptOcr")
public class ReceiptOcrPlugin extends Plugin {

    private TextRecognizer latin;
    private TextRecognizer devanagari;

    @PluginMethod
    public void recognize(PluginCall call) {
        String image = call.getString("image");
        if (image == null || image.isEmpty()) {
            call.reject("image is required");
            return;
        }
        int comma = image.indexOf(',');
        if (image.startsWith("data:") && comma > 0) image = image.substring(comma + 1);
        try {
            byte[] bytes = Base64.decode(image, Base64.DEFAULT);
            Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bitmap == null) {
                call.reject("not an image");
                return;
            }
            InputImage input = InputImage.fromBitmap(bitmap, 0);
            Text text;
            if (Boolean.TRUE.equals(call.getBoolean("devanagari", false))) {
                if (devanagari == null) devanagari = TextRecognition.getClient(new DevanagariTextRecognizerOptions.Builder().build());
                text = Tasks.await(devanagari.process(input));
            } else {
                if (latin == null) latin = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                text = Tasks.await(latin.process(input));
            }
            JSObject ret = new JSObject();
            ret.put("text", rows(text));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not read the bill: " + e.getMessage());
        }
    }

    private static String rows(Text text) {
        List<Text.Line> lines = new ArrayList<>();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                if (line.getBoundingBox() != null) lines.add(line);
            }
        }
        Collections.sort(lines, (a, b) -> Integer.compare(a.getBoundingBox().centerY(), b.getBoundingBox().centerY()));
        StringBuilder out = new StringBuilder();
        List<Text.Line> row = new ArrayList<>();
        int rowCenter = 0, rowHeight = 0;
        for (Text.Line line : lines) {
            Rect box = line.getBoundingBox();
            if (!row.isEmpty() && Math.abs(box.centerY() - rowCenter) > Math.max(rowHeight, box.height()) / 2) {
                appendRow(out, row);
                row.clear();
            }
            if (row.isEmpty()) {
                rowCenter = box.centerY();
                rowHeight = box.height();
            }
            row.add(line);
        }
        appendRow(out, row);
        return out.toString().trim();
    }

    private static void appendRow(StringBuilder out, List<Text.Line> row) {
        if (row.isEmpty()) return;
        Collections.sort(row, (a, b) -> Integer.compare(a.getBoundingBox().left, b.getBoundingBox().left));
        for (int i = 0; i < row.size(); i++) {
            if (i > 0) out.append("  ");
            out.append(row.get(i).getText());
        }
        out.append('\n');
    }
}
