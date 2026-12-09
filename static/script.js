function syncMobileViewportHeight() {
    const visibleHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    document.documentElement.style.setProperty("--app-height", `${visibleHeight}px`);
    window.scrollTo(0, 0);
}

syncMobileViewportHeight();
if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncMobileViewportHeight);
    window.visualViewport.addEventListener("scroll", syncMobileViewportHeight);
}
window.addEventListener("resize", syncMobileViewportHeight);
const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const welcomeScreen = document.getElementById("welcome-screen");
const clearBtn = document.getElementById("clear-btn");
const inputContainer = document.getElementById("input-container");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getCurrentTime() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// Textarea ko automatic line-by-line bada aur chhota karne ke liye
function autoResizeInput() {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 150) + "px";
}

// Search bar ke andar cursor-tracking spotlight
if (inputContainer) {
    inputContainer.addEventListener("mousemove", (e) => {
        const rect = inputContainer.getBoundingClientRect();
        inputContainer.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
        inputContainer.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
    });
}

// Type karte waqt auto-resize + glow pulse animation
let pulseTimeout;
userInput.addEventListener("input", () => {
    autoResizeInput();
    if (inputContainer) {
        inputContainer.classList.add("typing-pulse");
        clearTimeout(pulseTimeout);
        pulseTimeout = setTimeout(() => {
            inputContainer.classList.remove("typing-pulse");
        }, 280);
    }
});

function addMessage(text, className, senderLabel, isHTML = false) {
    if (welcomeScreen) welcomeScreen.style.display = "none";

    const msgDiv = document.createElement("div");
    msgDiv.classList.add("message", className);

    const metaDiv = document.createElement("div");
    metaDiv.classList.add("msg-meta");
    metaDiv.innerHTML = `<span class="sender">${senderLabel}</span><span>•</span><span>${getCurrentTime()}</span>`;

    const contentDiv = document.createElement("div");
    contentDiv.classList.add("msg-content");
    if (isHTML) {
        contentDiv.innerHTML = text;
    } else {
        contentDiv.textContent = text;
    }

    msgDiv.appendChild(metaDiv);
    msgDiv.appendChild(contentDiv);
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;

    return contentDiv;
}

// Code blocks ko dark box + language name + Copy button dene wala function
function enhanceCodeBlocks(container) {
    container.querySelectorAll("pre").forEach((pre) => {
        if (pre.parentElement.classList.contains("code-wrapper")) return;

        const codeEl = pre.querySelector("code");
        let lang = "code";

        if (codeEl) {
            const match = codeEl.className.match(/language-(\w+)/);
            if (match) lang = match[1];
            hljs.highlightElement(codeEl);
        }

        const wrapper = document.createElement("div");
        wrapper.className = "code-wrapper";

        const header = document.createElement("div");
        header.className = "code-header";

        const langSpan = document.createElement("span");
        langSpan.textContent = lang;

        const copyBtn = document.createElement("button");
        copyBtn.className = "copy-code-btn";
        copyBtn.textContent = "Copy";

        copyBtn.addEventListener("click", () => {
            const codeText = codeEl ? codeEl.innerText : pre.innerText;
            navigator.clipboard.writeText(codeText).then(() => {
                copyBtn.textContent = "Copied!";
                setTimeout(() => (copyBtn.textContent = "Copy"), 1800);
            });
        });

        header.appendChild(langSpan);
        header.appendChild(copyBtn);

        pre.parentNode.insertBefore(wrapper, pre);
        wrapper.appendChild(header);
        wrapper.appendChild(pre);
    });
}

async function sendMessage(customText = null) {
    const text = (customText || userInput.value).trim();
    if (!text) return;

    addMessage(text, "user-message", "YOU");
    userInput.value = "";
    autoResizeInput();

    const loadingContent = addMessage(
        '<div class="typing-dots"><span></span><span></span><span></span></div>',
        "bot-message",
        "JEEMUSS...❤️",
        true
    );

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: text })
        });

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let rawText = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const words = chunk.split(/(\s+)/);
            for (const word of words) {
                rawText += word;
                loadingContent.innerHTML = DOMPurify.sanitize(marked.parse(rawText));
                chatBox.scrollTop = chatBox.scrollHeight;
                if (word.trim()) {
                    await sleep(25);
                }
            }
        }

        // Message complete hone par code blocks mein colors aur Copy button add karein
        enhanceCodeBlocks(loadingContent);
        chatBox.scrollTop = chatBox.scrollHeight;
    } catch (error) {
        loadingContent.textContent = "Server se connect nahi ho paya bhai.";
    }
}

document.querySelectorAll(".prompt-card").forEach((card) => {
    card.addEventListener("click", () => {
        sendMessage(card.getAttribute("data-prompt"));
    });
});

clearBtn.addEventListener("click", () => {
    chatBox.querySelectorAll(".message").forEach((msg) => msg.remove());
    if (welcomeScreen) welcomeScreen.style.display = "block";
});

sendBtn.addEventListener("click", () => sendMessage());

// Enter se send aur Shift + Enter se new line
userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// Auto-typing placeholder
const placeholders = [
    "Kuch bhi puch bhai...",
    "Python ya MERN ka koi doubt?",
    "Code likhwana hai kya?",
    "Start a conversation..."
];

let pIndex = 0;
let charIndex = 0;
let isDeleting = false;

function animatePlaceholder() {
    const currentText = placeholders[pIndex];
    userInput.placeholder = isDeleting
        ? currentText.substring(0, charIndex--)
        : currentText.substring(0, charIndex++);

    let speed = isDeleting ? 35 : 70;

    if (!isDeleting && charIndex === currentText.length + 1) {
        speed = 2000;
        isDeleting = true;
    } else if (isDeleting && charIndex === 0) {
        isDeleting = false;
        pIndex = (pIndex + 1) % placeholders.length;
        speed = 400;
    }

    setTimeout(animatePlaceholder, speed);
}

animatePlaceholder();