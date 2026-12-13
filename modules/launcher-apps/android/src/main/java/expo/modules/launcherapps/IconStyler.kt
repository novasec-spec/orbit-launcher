package expo.modules.launcherapps

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build

/**
 * 0.4: rounded icons for the Classic look.
 * Keeps an app's own coloured background, but swaps plain white plates
 * (and the white squares some phones put behind older icons) for a tinted
 * tile, then rounds the corners.
 */
object IconStyler {
  private const val CORNER = 0.26f

  private class Dominant(val hue: Float, val sat: Float, val share: Float)
  private class Stats(val lum: Float, val sat: Float, val opaque: Float)

  fun rounded(d: Drawable, px: Int, colour: Boolean): Bitmap = round(square(d, px, colour), px)

  /**
   * 0.5: the same clean-up as [rounded] but left square, for the Liquid look,
   * which rounds and glosses the icon itself.
   */
  fun square(d: Drawable, px: Int, colour: Boolean): Bitmap {
    val content = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(content)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && d is AdaptiveIconDrawable) {
      val inset = px / 4
      val bg = d.background?.let { layer(it, px, inset) }
      val fg = d.foreground?.let { layer(it, px, inset) }
      val bgStats = bg?.let { stats(it) }
      val plain = bgStats == null || bgStats.opaque < 0.5f || (bgStats.lum > 0.72f && bgStats.sat < 0.18f)
      if (!plain) {
        bg?.let { canvas.drawBitmap(it, 0f, 0f, null) }
        fg?.let { canvas.drawBitmap(it, 0f, 0f, null) }
      } else {
        var mono: Bitmap? = null
        if (colour && Build.VERSION.SDK_INT >= 33) {
          mono = d.monochrome?.let { layer(it, px, inset) }
        }
        // Some phones bake a white plate into the foreground too.
        placeArt(canvas, px, fg?.let { removeWhitePlate(it) }, mono, colour, full = true)
      }
    } else {
      val art = toBitmap(d, px)
      val cleaned = removeWhitePlate(art)
      if (cornersOpaque(cleaned)) {
        // A full square picture of its own: just round it.
        canvas.drawBitmap(cleaned, null, Rect(0, 0, px, px), Paint(Paint.FILTER_BITMAP_FLAG))
      } else {
        placeArt(canvas, px, trim(cleaned), null, colour, full = false)
      }
    }
    return content
  }

  /** Tile plus logo, used when the app has no background of its own (or a plain white one). */
  private fun placeArt(canvas: Canvas, px: Int, art: Bitmap?, mono: Bitmap?, colour: Boolean, full: Boolean) {
    val dom = art?.let { dominant(it) }
    val st = art?.let { stats(it) }
    val vivid = colour && dom != null && (mono != null || dom.share > 0.7f)
    drawTile(canvas, px, dom, vivid)
    val logo = if (vivid && mono != null) mono else art ?: return
    val whiten = vivid || (st != null && st.lum < 0.3f && st.sat < 0.25f)
    val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    if (whiten) paint.colorFilter = PorterDuffColorFilter(Color.WHITE, PorterDuff.Mode.SRC_IN)
    if (full) {
      canvas.drawBitmap(logo, 0f, 0f, paint)
    } else {
      // Fit the trimmed picture into the middle 70% of the tile.
      val box = px * 0.7f
      val scale = box / maxOf(logo.width, logo.height).toFloat()
      val w = logo.width * scale
      val h = logo.height * scale
      val l = (px - w) / 2f
      val t = (px - h) / 2f
      canvas.drawBitmap(logo, null, RectF(l, t, l + w, t + h), paint)
    }
  }

  private fun drawTile(canvas: Canvas, px: Int, dom: Dominant?, vivid: Boolean) {
    val top: Int
    val bottom: Int
    if (vivid && dom != null) {
      val s = dom.sat.coerceIn(0.55f, 0.85f)
      top = Color.HSVToColor(floatArrayOf(dom.hue, s * 0.85f, 0.82f))
      bottom = Color.HSVToColor(floatArrayOf(dom.hue, s, 0.56f))
    } else if (dom != null) {
      top = Color.HSVToColor(floatArrayOf(dom.hue, 0.34f, 0.36f))
      bottom = Color.HSVToColor(floatArrayOf(dom.hue, 0.42f, 0.2f))
    } else {
      top = Color.rgb(0x40, 0x47, 0x5A)
      bottom = Color.rgb(0x1E, 0x22, 0x30)
    }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.shader = LinearGradient(0f, 0f, 0f, px.toFloat(), top, bottom, Shader.TileMode.CLAMP)
    canvas.drawRect(0f, 0f, px.toFloat(), px.toFloat(), paint)
  }

  private fun round(content: Bitmap, px: Int): Bitmap {
    val out = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val c = Canvas(out)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    paint.shader = BitmapShader(content, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    val r = px * CORNER
    c.drawRoundRect(RectF(0f, 0f, px.toFloat(), px.toFloat()), r, r, paint)
    // Thin light edge on top so the tile reads as a shape on dark wallpapers.
    val edge = Paint(Paint.ANTI_ALIAS_FLAG)
    edge.style = Paint.Style.STROKE
    edge.strokeWidth = maxOf(1f, px / 96f)
    edge.color = Color.argb(46, 255, 255, 255)
    val h = edge.strokeWidth / 2f
    c.drawRoundRect(RectF(h, h, px - h, px - h), r, r, edge)
    return out
  }

  private fun layer(d: Drawable, px: Int, inset: Int): Bitmap {
    val b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    d.setBounds(-inset, -inset, px + inset, px + inset)
    d.draw(Canvas(b))
    return b
  }

  private fun toBitmap(d: Drawable, px: Int): Bitmap {
    if (d is BitmapDrawable && d.bitmap != null) {
      return Bitmap.createScaledBitmap(d.bitmap, px, px, true).copy(Bitmap.Config.ARGB_8888, true)
    }
    val b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    d.setBounds(0, 0, px, px)
    d.draw(Canvas(b))
    return b
  }

  /** White or light grey, as phones use for icon plates (vivo, Samsung, Xiaomi). */
  private fun nearWhite(p: Int): Boolean {
    if (Color.alpha(p) <= 120) return false
    val r = Color.red(p)
    val g = Color.green(p)
    val b = Color.blue(p)
    val lo = minOf(r, minOf(g, b))
    val hi = maxOf(r, maxOf(g, b))
    return lo > 200 && hi - lo < 28
  }

  /**
   * Clears a white square or circle behind the art, filling in from the edges.
   * Soft shadows and see-through edge pixels are passed through, so a plate
   * with a drop shadow is still reached. Kept only when it removed a real plate.
   */
  private fun removeWhitePlate(src: Bitmap): Bitmap {
    val w = src.width
    val h = src.height
    val px = IntArray(w * h)
    src.getPixels(px, 0, w, 0, 0, w, h)
    val seen = BooleanArray(w * h)
    val queue = IntArray(w * h)
    var head = 0
    var tail = 0
    var whites = 0
    var minX = w
    var maxX = -1
    var minY = h
    var maxY = -1
    fun push(i: Int) {
      if (!seen[i]) {
        seen[i] = true
        val p = px[i]
        if (Color.alpha(p) < 200 || nearWhite(p)) queue[tail++] = i
      }
    }
    for (x in 0 until w) { push(x); push((h - 1) * w + x) }
    for (y in 0 until h) { push(y * w); push(y * w + w - 1) }
    while (head < tail) {
      val i = queue[head++]
      val x = i % w
      val y = i / w
      if (nearWhite(px[i])) {
        whites++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
      px[i] = Color.TRANSPARENT
      if (x > 0) push(i - 1)
      if (x < w - 1) push(i + 1)
      if (y > 0) push(i - w)
      if (y < h - 1) push(i + w)
    }
    // A plate covers a good part of the icon; a few white edge pixels are not one.
    // It must also stretch across most of the icon, like a plate does.
    if (whites < w * h * 0.12f) return src
    if (maxX - minX < w * 0.7f || maxY - minY < h * 0.7f) return src
    val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    out.setPixels(px, 0, w, 0, 0, w, h)
    return out
  }

  private fun cornersOpaque(b: Bitmap): Boolean {
    val w = b.width
    val h = b.height
    val m = maxOf(1, w / 20)
    val pts = listOf(m to m, w - 1 - m to m, m to h - 1 - m, w - 1 - m to h - 1 - m)
    return pts.all { (x, y) -> Color.alpha(b.getPixel(x, y)) > 220 }
  }

  /** Crops away transparent margins so small art fills its tile. */
  private fun trim(b: Bitmap): Bitmap {
    val w = b.width
    val h = b.height
    val px = IntArray(w * h)
    b.getPixels(px, 0, w, 0, 0, w, h)
    var l = w
    var t = h
    var r = -1
    var btm = -1
    for (y in 0 until h) for (x in 0 until w) {
      if (Color.alpha(px[y * w + x]) > 24) {
        if (x < l) l = x
        if (x > r) r = x
        if (y < t) t = y
        if (y > btm) btm = y
      }
    }
    if (r < l || btm < t) return b
    return Bitmap.createBitmap(b, l, t, r - l + 1, btm - t + 1)
  }

  private fun stats(b: Bitmap): Stats {
    val w = b.width
    val h = b.height
    val px = IntArray(w * h)
    b.getPixels(px, 0, w, 0, 0, w, h)
    var n = 0
    var lum = 0f
    var sat = 0f
    val hsv = FloatArray(3)
    var i = 0
    while (i < px.size) {
      val p = px[i]
      if (Color.alpha(p) > 128) {
        n++
        lum += (0.299f * Color.red(p) + 0.587f * Color.green(p) + 0.114f * Color.blue(p)) / 255f
        Color.colorToHSV(p, hsv)
        sat += hsv[1]
      }
      i += 2
    }
    val total = (px.size + 1) / 2
    if (n == 0) return Stats(0f, 0f, 0f)
    return Stats(lum / n, sat / n, n.toFloat() / total)
  }

  private fun dominant(b: Bitmap): Dominant? {
    val w = b.width
    val h = b.height
    val px = IntArray(w * h)
    b.getPixels(px, 0, w, 0, 0, w, h)
    val bins = IntArray(24)
    val hueSum = FloatArray(24)
    val satSum = FloatArray(24)
    var opaque = 0
    var coloured = 0
    val hsv = FloatArray(3)
    var i = 0
    while (i < px.size) {
      val p = px[i]
      if (Color.alpha(p) > 128) {
        opaque++
        Color.colorToHSV(p, hsv)
        if (hsv[1] > 0.25f && hsv[2] > 0.2f) {
          coloured++
          val k = ((hsv[0] / 15f).toInt()).coerceIn(0, 23)
          bins[k]++
          hueSum[k] += hsv[0]
          satSum[k] += hsv[1]
        }
      }
      i += 2
    }
    if (opaque == 0 || coloured < opaque * 0.08f) return null
    var best = 0
    for (k in 1 until 24) if (bins[k] > bins[best]) best = k
    // Neighbouring bins count toward the share, so one hue split across a bin edge still reads as one colour.
    val near = bins[best] + bins[(best + 1) % 24] + bins[(best + 23) % 24]
    return Dominant(hueSum[best] / bins[best], satSum[best] / bins[best], near.toFloat() / coloured)
  }
}
