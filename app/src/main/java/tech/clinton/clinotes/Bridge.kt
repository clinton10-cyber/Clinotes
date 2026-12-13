package tech.clinton.clinotes

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Everything the web UI needs from Android. API keys are stored here and never sent to the page. */
class Bridge(private val a: MainActivity) {
    private val prefs = a.getSharedPreferences("clinotes", Context.MODE_PRIVATE)

    // ---- device ------------------------------------------------------------------------------
    @JavascriptInterface
    fun getNet(): String = try {
        val cm = a.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val c = cm.getNetworkCapabilities(cm.activeNetwork)
        if (c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
            if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) "wifi" else "cell"
        } else "none"
    } catch (_: Throwable) { "none" }

    @JavascriptInterface
    fun micGranted(): Boolean =
        Build.VERSION.SDK_INT < 23 || a.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED

    @JavascriptInterface
    fun askMic() {
        a.runOnUiThread { if (Build.VERSION.SDK_INT >= 23) a.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 7) }
    }

    /** Opens a web page in the browser. Only http(s) links are allowed. */
    @JavascriptInterface
    fun openUrl(url: String): Boolean = try {
        if (!(url.startsWith("https://") || url.startsWith("http://"))) false
        else { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true }
    } catch (_: Throwable) { false }

    /** Matches the system bars to the page colour. */
    @JavascriptInterface
    fun setBars(color: String, dark: Boolean) {
        a.runOnUiThread {
            try {
                val c = Color.parseColor(color)
                a.window.statusBarColor = c
                a.window.navigationBarColor = c
                var f = a.window.decorView.systemUiVisibility
                f = if (dark) f and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv() else f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                if (Build.VERSION.SDK_INT >= 26) {
                    f = if (dark) f and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv() else f or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                }
                a.window.decorView.systemUiVisibility = f
            } catch (_: Throwable) {}
        }
    }

    @JavascriptInterface fun getPref(k: String): String = prefs.getString("p_$k", "") ?: ""
    @JavascriptInterface fun setPref(k: String, v: String) { prefs.edit().putString("p_$k", v).apply() }

    /** Saves an exported file. kind "pic" goes to Pictures/Clinotes, anything else to Download/Clinotes. */
    @JavascriptInterface
    fun saveFile(b64: String, name: String, mime: String, kind: String): Boolean = try {
        val bytes = Base64.decode(b64, Base64.DEFAULT)
        val fn = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val pic = kind == "pic"
        if (Build.VERSION.SDK_INT >= 29) {
            val cv = ContentValues()
            val coll: Uri
            if (pic) {
                cv.put(MediaStore.Images.Media.DISPLAY_NAME, fn)
                cv.put(MediaStore.Images.Media.MIME_TYPE, mime)
                cv.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Clinotes")
                coll = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
            } else {
                cv.put(MediaStore.Downloads.DISPLAY_NAME, fn)
                cv.put(MediaStore.Downloads.MIME_TYPE, mime)
                cv.put(MediaStore.Downloads.RELATIVE_PATH, "Download/Clinotes")
                coll = MediaStore.Downloads.EXTERNAL_CONTENT_URI
            }
            val uri = a.contentResolver.insert(coll, cv)
            if (uri == null) false else { a.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }; true }
        } else {
            val base = a.getExternalFilesDir(if (pic) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS)
            val d = File(base, "Clinotes"); d.mkdirs()
            File(d, fn).writeBytes(bytes); true
        }
    } catch (_: Throwable) { false }

    // ---- AI keys (one profile per provider, kept only in Kotlin SharedPreferences) ---------------
    private fun load(): MutableList<AiProfile> {
        val out = ArrayList<AiProfile>()
        try {
            val arr = JSONArray(prefs.getString("ai_profiles", "[]") ?: "[]")
            for (i in 0 until arr.length()) { val q = AiProfile.fromStore(arr.getJSONObject(i)); if (q.provider in Providers.ids) out.add(q) } // drops keys of removed providers (OpenRouter)
        } catch (_: Exception) {}
        return out
    }

    private fun store(list: List<AiProfile>) {
        val arr = JSONArray(); list.forEach { arr.put(it.toStore()) }
        prefs.edit().putString("ai_profiles", arr.toString()).apply()
    }

    private fun activeId(list: List<AiProfile>): String {
        val s = prefs.getString("ai_active", "") ?: ""
        if (list.any { it.id == s && it.usable() }) return s
        return list.firstOrNull { it.usable() }?.id ?: ""
    }

    private fun ok(): String = JSONObject().put("ok", true).toString()
    private fun err(m: String): String = JSONObject().put("ok", false).put("error", m).toString()

    @JavascriptInterface
    fun hasAI(): Boolean = load().any { it.usable() }

    /** Saved providers with the key masked. */
    @JavascriptInterface
    @Synchronized
    fun aiList(): String {
        val list = load(); val act = activeId(list)
        val arr = JSONArray()
        list.forEach { p ->
            arr.put(p.toPublic(p.id == act).put("audio", AiClient.supportsAudio(p)).put("usable", p.usable()))
        }
        return arr.toString()
    }

    @JavascriptInterface
    @Synchronized
    fun aiSave(provider: String, key: String, model: String, baseUrl: String): String {
        if (provider !in Providers.ids) return err("Unknown provider")
        val list = load()
        val old = list.firstOrNull { it.id == provider }
        val k = key.trim().ifEmpty { old?.key ?: "" }
        val m = model.trim().ifEmpty { Providers.defaultModel(provider) }
        val p = AiProfile(provider, Providers.label(provider), provider, k, m, baseUrl.trim(), true)
        if (provider == "custom") {
            if (p.baseUrl.isBlank() || p.model.isBlank()) return err("Enter the server address and a model name")
        } else if (k.isBlank()) return err("Paste your API key first")
        list.removeAll { it.id == provider }
        list.add(p)
        store(list)
        if (activeId(list).isEmpty() || list.size == 1) prefs.edit().putString("ai_active", provider).apply()
        return ok()
    }

    @JavascriptInterface
    @Synchronized
    fun aiRemove(provider: String): String {
        val list = load(); list.removeAll { it.id == provider }; store(list)
        if ((prefs.getString("ai_active", "") ?: "") == provider) prefs.edit().putString("ai_active", activeId(list)).apply()
        return ok()
    }

    @JavascriptInterface
    @Synchronized
    fun aiActive(provider: String): String {
        if (load().none { it.id == provider && it.usable() }) return err("Save a key for that provider first")
        prefs.edit().putString("ai_active", provider).apply()
        return ok()
    }

    private fun run(id: String, p: AiProfile?, system: String, prompt: String, maxTokens: Int) {
        Thread {
            val res = JSONObject()
            if (p == null) {
                res.put("ok", false).put("error", "Add an API key in Settings first.")
            } else {
                try {
                    res.put("ok", true).put("text", AiClient.call(p, system, prompt, maxTokens, 110000)).put("via", p.name)
                } catch (e: AiException) {
                    res.put("ok", false).put("error", e.message ?: "Request failed")
                } catch (_: Throwable) {
                    res.put("ok", false).put("error", "Request failed")
                }
            }
            a.js("window.__ai(${JSONObject.quote(id)}, ${JSONObject.quote(res.toString())})")
        }.start()
    }

    /** Runs a prompt on the active provider. The answer comes back through window.__ai(id, json). */
    @JavascriptInterface
    fun aiAsk(id: String, system: String, prompt: String, maxTokens: Int) {
        val list = load(); val act = activeId(list)
        run(id, list.firstOrNull { it.id == act }, system, prompt, maxTokens.coerceIn(100, 6000))
    }

    /** Checks the saved key: a text reply, and a voice request when the provider can read audio. */
    @JavascriptInterface
    fun aiTest(id: String, provider: String) {
        val p = load().firstOrNull { it.id == provider && it.usable() }
        Thread {
            val res = if (p == null) {
                JSONObject().put("ok", false).put("error", "Save a key for that provider first")
            } else {
                try { AiClient.check(p) } catch (e: AiException) {
                    JSONObject().put("ok", false).put("error", e.message ?: "The check failed")
                } catch (_: Throwable) {
                    JSONObject().put("ok", false).put("error", "The check failed")
                }
            }
            a.js("window.__ai(${JSONObject.quote(id)}, ${JSONObject.quote(res.toString())})")
        }.start()
    }
}
