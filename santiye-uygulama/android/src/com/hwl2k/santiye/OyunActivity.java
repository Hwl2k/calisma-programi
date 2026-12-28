package com.hwl2k.santiye;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** Oyunun dosyalarını uygulamanın içinden verir; internet izni yoktur. */
public class OyunActivity extends Activity {
    private static final String SUNUCU = "santiye.invalid";
    private WebView web;

    @Override
    protected void onCreate(Bundle durum) {
        super.onCreate(durum);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        ac();
    }

    private void ac() {
        web = new WebView(this);
        web.setBackgroundColor(0xFF000000);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings a = web.getSettings();
        a.setJavaScriptEnabled(true);
        a.setDomStorageEnabled(true);
        a.setMediaPlaybackRequiresUserGesture(false);
        a.setAllowFileAccess(false);
        a.setAllowContentAccess(false);
        a.setTextZoom(100);
        web.setWebViewClient(new Istemci());
        setContentView(web);
        tamEkran();
        web.loadUrl("https://" + SUNUCU + "/index.html");
    }

    private final class Istemci extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest istek) {
            Uri u = istek.getUrl();
            if (!SUNUCU.equals(u.getHost())) return null;
            String yol = u.getPath();
            if (yol == null || yol.equals("/")) yol = "/index.html";
            try {
                String tur = tur(yol);
                boolean metin = tur.startsWith("text/");
                return new WebResourceResponse(tur, metin ? "utf-8" : null, getAssets().open("oyun" + yol));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                        Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest istek) {
            if (SUNUCU.equals(istek.getUrl().getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, istek.getUrl()));
            } catch (ActivityNotFoundException e) {
                // Tarayıcı yoksa bağlantı açılmaz, oyun devam eder.
            }
            return true;
        }

        // Bellek dolup görüntü süreci kapanırsa oyun kendini yeniden açar.
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            v.destroy();
            ac();
            return true;
        }
    }

    private static String tur(String yol) {
        if (yol.endsWith(".html")) return "text/html";
        if (yol.endsWith(".js")) return "text/javascript";
        if (yol.endsWith(".css")) return "text/css";
        if (yol.endsWith(".webp")) return "image/webp";
        if (yol.endsWith(".woff2")) return "font/woff2";
        if (yol.endsWith(".glb")) return "model/gltf-binary";
        return "application/octet-stream";
    }

    @SuppressWarnings("deprecation")
    private void tamEkran() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean odak) {
        super.onWindowFocusChanged(odak);
        if (odak) tamEkran();
    }

    // Geri tuşu oyunu kapatmasın, mola menüsünü açıp kapatsın.
    @Override
    public boolean onKeyDown(int tus, KeyEvent olay) {
        if (tus == KeyEvent.KEYCODE_BACK) {
            web.evaluateJavascript("dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape'}));"
                    + "dispatchEvent(new KeyboardEvent('keyup',{code:'Escape',key:'Escape'}))", null);
            return true;
        }
        return super.onKeyDown(tus, olay);
    }

    @Override
    protected void onPause() { web.onPause(); super.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
