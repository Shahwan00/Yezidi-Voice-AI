export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const allowedOrigin = process.env.APP_ORIGIN;
  const requestOrigin = req.headers.origin;
  if (allowedOrigin && requestOrigin && requestOrigin !== allowedOrigin) {
    return res.status(403).json({ error: "Origin not allowed" });
  }

  const apiKey = process.env.KURDISH_TTS_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "TTS is not configured. Add KURDISH_TTS_API_KEY in the deployment environment."
    });
  }

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "Text is required." });
  if (text.length > 500) {
    return res.status(413).json({ error: "Free TTS requests are limited to 500 characters." });
  }

  try {
    const upstream = await fetch("https://www.kurdishtts.com/api/tts-proxy", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text,
        speaker_id: process.env.KURDISH_TTS_SPEAKER_ID || "kurmanji_6",
        model_version: "v4",
        format: "mp3"
      })
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      console.error("Kurdish TTS provider error:", upstream.status, detail.slice(0, 500));
      return res.status(upstream.status).json({
        error: upstream.status === 401
          ? "The Kurdish TTS API key is invalid."
          : upstream.status === 403
            ? "The Kurdish TTS plan or monthly quota does not allow this request."
            : "The Kurdish TTS provider could not generate speech."
      });
    }

    const audio = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Length", String(audio.length));
    return res.status(200).send(audio);
  } catch (error) {
    console.error("TTS proxy failed:", error);
    return res.status(502).json({ error: "Could not reach the Kurdish TTS service." });
  }
}
