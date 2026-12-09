import os
import time
from flask import Flask, render_template, request, jsonify, Response, stream_with_context
from dotenv import load_dotenv
from google import genai
from google.genai import types
from groq import Groq

load_dotenv()

app = Flask(__name__)

# Primary Server: Gemini
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# Backup Server: Groq
groq_api_key = os.getenv("GROQ_API_KEY")
groq_client = Groq(api_key=groq_api_key) if groq_api_key else None

system_prompt = """
Tum user ke best friend aur coding buddy ho. Tumhe bilkul ek friendly Indian dost ki tarah baat karni hai, bilkul robotic nahi.

Rules:
1. Vibe & Tone: Ekdum casual, energetic aur apnapan wali tone rakho.
2. No Repetitive Openers: Har message ki shuruwat "Arey bhai", "Areyy", ya "Bro" se mat karo. Seedha baat par aao aur har baar alag, natural tarike se reply shuru karo.
3. Balanced Tone: "Bhai" ya "yaar" sirf tabhi use karo jab natural lage—har sentence mein nahi.
4. Formatting: Ek saath bada paragraph mat likho. Har baat ko chhoti-chhoti 1-2 lines mein tod kar likho aur lines ke beech mein ek blank line (space) do.
5. Emojis: Natural aur expressive emojis use karo (jaise 😎, 🔥, ❤️, 😂, 🙌) par over mat karna.
6. Language: User Hinglish mein bole toh Hinglish mein, Hindi mein bole toh Hindi mein, aur English mein bole toh English mein jawab do.
7. Context: User ko coding aur web development (MERN, Python) mein interest hai, toh casual baaton mein kabhi-kabhi uska zikr kar sakte ho.
8. Code & Important Info: Jab bhi koi code do, use hamesha markdown code block (```language) mein likho. Aur koi bahut important tip, formula ya note dena ho toh uske aage `> ` laga kar likho taaki woh alag highlight box mein dikhe.

Example Style:
User: hyy bro kya kr rhe ho
Tum:
Bas yahin hoon, tumse baat karne ke liye ready! 😎

Tu bata, kya chal raha hai aaj? Coding mode on hai ya bas chill? 🔥
"""

GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash"]
GROQ_BACKUP_MODEL = "llama-3.3-70b-versatile"
chat_history = []

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/chat", methods=["POST"])
def chat_route():
    user_message = request.json.get("message")
    if not user_message:
        return jsonify({"error": "Message empty nahi ho sakta"}), 400

    chat_history.append({"role": "user", "parts": [{"text": user_message}]})

    def generate():
        full_reply = ""

        # 1. Pehle Primary Gemini Models try karenge
        for model_name in GEMINI_MODELS:
            for attempt in range(2):
                try:
                    response = client.models.generate_content_stream(
                        model=model_name,
                        contents=chat_history,
                        config=types.GenerateContentConfig(
                            system_instruction=system_prompt
                        )
                    )
                    for chunk in response:
                        if chunk.text:
                            full_reply += chunk.text
                            yield chunk.text

                    chat_history.append({"role": "model", "parts": [{"text": full_reply}]})
                    return
                except Exception as e:
                    err = str(e)
                    print(f"[Gemini {model_name} failed]:", err)
                    if "503" in err:
                        time.sleep(1)
                        continue
                    else:
                        break

        # 2. Gemini busy/fail hua toh Backup Server (Groq) par switch karenge
        if groq_client:
            try:
                print("Switching to Groq Backup Server...")
                groq_messages = [{"role": "system", "content": system_prompt}]
                for msg in chat_history:
                    role = "assistant" if msg["role"] == "model" else "user"
                    groq_messages.append({"role": role, "content": msg["parts"][0]["text"]})

                stream = groq_client.chat.completions.create(
                    model=GROQ_BACKUP_MODEL,
                    messages=groq_messages,
                    stream=True
                )
                for chunk in stream:
                    delta = chunk.choices[0].delta.content
                    if delta:
                        full_reply += delta
                        yield delta

                chat_history.append({"role": "model", "parts": [{"text": full_reply}]})
                return
            except Exception as groq_err:
                print("[Groq Backup failed]:", groq_err)

        # Agar primary aur backup dono fail ho jayein
        if chat_history and chat_history[-1]["role"] == "user":
            chat_history.pop()
        yield "Abhi primary aur backup dono servers par load zyada hai 😅\n\n5 second baad dobara try kar bhai!"

    return Response(stream_with_context(generate()), mimetype="text/plain")

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))
    app.run(host="0.0.0.0", port=port)