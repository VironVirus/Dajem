package com.dajemgroup.app;

import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    private static final String OFFLINE_FALLBACK_BASE = "file:///android_asset/public/index.html?offline=1";

    private static final Set<String> EXTERNAL_SCHEMES = new HashSet<>(Arrays.asList(
        "tel",
        "mailto",
        "sms",
        "geo",
        "whatsapp",
        "intent"
    ));

    private static final Set<String> EXTERNAL_HOSTS = new HashSet<>(Arrays.asList(
        "wa.me",
        "api.whatsapp.com",
        "chat.whatsapp.com",
        "maps.google.com",
        "maps.app.goo.gl",
        "facebook.com",
        "www.facebook.com",
        "m.facebook.com",
        "instagram.com",
        "www.instagram.com",
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtu.be",
        "x.com",
        "twitter.com",
        "linkedin.com",
        "www.linkedin.com"
    ));

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();

            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request != null ? request.getUrl() : null;
                    if (uri == null) {
                        return super.shouldOverrideUrlLoading(view, request);
                    }

                    String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
                    String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";

                    // Allow the bundled offline fallback screen to load inside the WebView.
                    if ("file".equals(scheme) && uri.toString().startsWith("file:///android_asset/")) {
                        return false;
                    }

                    if (EXTERNAL_SCHEMES.contains(scheme)) {
                        openExternalUri(view, uri, scheme);
                        return true;
                    }

                    if (("http".equals(scheme) || "https".equals(scheme)) && EXTERNAL_HOSTS.contains(host)) {
                        openExternalUri(view, uri, scheme);
                        return true;
                    }

                    return super.shouldOverrideUrlLoading(view, request);
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    super.onReceivedError(view, request, error);

                    if (request == null || !request.isForMainFrame()) {
                        return;
                    }

                    Uri failedUri = request.getUrl();
                    if (failedUri != null && "file".equalsIgnoreCase(failedUri.getScheme())) {
                        return;
                    }

                    String fallbackUrl = OFFLINE_FALLBACK_BASE;
                    if (failedUri != null && failedUri.getHost() != null) {
                        String failedHost = failedUri.getHost().toLowerCase(Locale.US);
                        if ("dajemgroup.com".equals(failedHost) || failedHost.endsWith(".dajemgroup.com")) {
                            fallbackUrl = OFFLINE_FALLBACK_BASE + "&retry=" + Uri.encode(failedUri.toString());
                        }
                    }

                    view.loadUrl(fallbackUrl);
                }
            });

            getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    String currentUrl = webView.getUrl();
                    if (currentUrl != null && currentUrl.startsWith("file:///android_asset/")) {
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        return;
                    }

                    webView.evaluateJavascript(
                        "(function(){var event=new Event('dajem:native-back',{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented;})()",
                        handled -> {
                            if ("true".equals(handled)) return;
                            if (webView.canGoBack()) {
                                webView.goBack();
                            } else {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            }
                        }
                    );
                }
            });

            webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
                try {
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    String effectiveMime = (url != null && url.contains(".apk"))
                        ? "application/vnd.android.package-archive"
                        : mimetype;
                    request.setMimeType(effectiveMime);

                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) {
                        request.addRequestHeader("cookie", cookies);
                    }
                    if (userAgent != null) {
                        request.addRequestHeader("User-Agent", userAgent);
                    }
                    request.setDescription("Saving your DAJEM file to Downloads");
                    String fileName = URLUtil.guessFileName(url, contentDisposition, effectiveMime);
                    if (!fileName.endsWith(".apk") && url != null && url.contains(".apk")) {
                        fileName = "dajem-app.apk";
                    }
                    request.setTitle(fileName);
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);

                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(
                            getApplicationContext(),
                            "Downloading " + fileName + " to Downloads.",
                            Toast.LENGTH_LONG
                        ).show();
                        return;
                    }
                } catch (Exception ignored) {
                    // Fall through to system browser handoff
                }

                try {
                    Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(browserIntent);
                } catch (Exception ignored) {
                    Toast.makeText(getApplicationContext(), "Unable to download this file.", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    private void openExternalUri(WebView view, Uri uri, String scheme) {
        try {
            Intent intent;
            if ("intent".equals(scheme)) {
                intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
            } else {
                intent = new Intent(Intent.ACTION_VIEW, uri);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException | URISyntaxException ex) {
            if ("intent".equals(scheme)) {
                try {
                    Intent parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                    String fallbackUrl = parsed.getStringExtra("browser_fallback_url");
                    if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                        view.loadUrl(fallbackUrl);
                        return;
                    }
                } catch (Exception ignored) {
                    // Fall through to Toast
                }
            }
            Toast.makeText(getApplicationContext(), "No app installed to open this link.", Toast.LENGTH_SHORT).show();
        }
    }
}
