import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    collection,
    doc,
    setDoc,
    addDoc,
    query,
    orderBy,
    onSnapshot,
    serverTimestamp,
    getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const GUEST_SESSION_KEY = "cbg_guest_session_id";
const GUEST_NAME_KEY = "cbg_guest_name";

let activeSessionId = null;
let currentCustomerName = "Khách truy cập";
let currentCustomerEmail = "";
let unsubscribeMessages = null;
let isChatOpen = false;
let unreadCount = 0;

function getOrCreateGuestSessionId() {
    let sid = localStorage.getItem(GUEST_SESSION_KEY);
    if (!sid) {
        sid = "guest_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9);
        localStorage.setItem(GUEST_SESSION_KEY, sid);
    }
    return sid;
}

function formatTime(ts) {
    if (!ts || !ts.toDate) return "";
    const d = ts.toDate();
    return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function updateUnreadBadge() {
    const badge = document.getElementById("chatUnreadBadge");
    if (!badge) return;
    if (unreadCount > 0 && !isChatOpen) {
        badge.style.display = "flex";
        badge.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
    } else {
        badge.style.display = "none";
    }
}

window.toggleChat = function () {
    const chatBox = document.getElementById("chatBox");
    if (!chatBox) return;

    isChatOpen = chatBox.style.display !== "flex";
    chatBox.style.display = isChatOpen ? "flex" : "none";

    if (isChatOpen) {
        unreadCount = 0;
        updateUnreadBadge();
        const chatBody = document.getElementById("chatBody");
        if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;
        const input = document.getElementById("chatInput");
        if (input) input.focus();
    }
};

window.saveGuestName = async function () {
    const nameInput = document.getElementById("guestNameInput");
    if (!nameInput) return;
    const val = nameInput.value.trim();
    if (!val) return;

    currentCustomerName = val;
    localStorage.setItem(GUEST_NAME_KEY, val);
    nameInput.value = "";
    nameInput.placeholder = `Đang chat với tên: ${val}`;

    if (activeSessionId) {
        await setDoc(
            doc(db, "chatSessions", activeSessionId),
            { customerName: currentCustomerName, updatedAt: serverTimestamp() },
            { merge: true }
        );
    }
};

function subscribeToSessionMessages(sessionId) {
    if (unsubscribeMessages) {
        unsubscribeMessages();
    }

    const chatBody = document.getElementById("chatBody");
    if (!chatBody) return;

    const welcomeText =
        chatBody.dataset.welcome ||
        "Chào bạn! Cát Bà Glow có thể giúp gì cho kỳ nghỉ của bạn?";

    const msgsRef = collection(db, "chatSessions", sessionId, "messages");
    const q = query(msgsRef, orderBy("createdAt", "asc"));

    let initialLoad = true;

    unsubscribeMessages = onSnapshot(q, (snapshot) => {
        chatBody.innerHTML = `<div class="message bot-message">${escapeHtml(welcomeText)}</div>`;

        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const isCustomer = data.senderRole === "customer";
            const msgDiv = document.createElement("div");
            msgDiv.className = `message ${isCustomer ? "user-message" : "bot-message"}`;

            const timeStr = formatTime(data.createdAt);
            msgDiv.innerHTML = `
                ${escapeHtml(data.text || "")}
                ${timeStr ? `<span class="message-time">${timeStr}</span>` : ""}
            `;
            chatBody.appendChild(msgDiv);
        });

        if (!initialLoad && !isChatOpen) {
            snapshot.docChanges().forEach((change) => {
                if (change.type === "added" && change.doc.data().senderRole === "admin") {
                    unreadCount += 1;
                }
            });
            updateUnreadBadge();
        }
        initialLoad = false;
        chatBody.scrollTop = chatBody.scrollHeight;
    });
}

window.sendMessage = async function () {
    const input = document.getElementById("chatInput");
    if (!input || !activeSessionId) return;

    const text = input.value.trim();
    if (!text) return;

    input.value = "";

    try {
        const sessionRef = doc(db, "chatSessions", activeSessionId);
        await setDoc(
            sessionRef,
            {
                sessionId: activeSessionId,
                customerName: currentCustomerName,
                customerEmail: currentCustomerEmail,
                lastMessage: text,
                lastSenderRole: "customer",
                unreadByAdmin: true,
                pageTitle: document.title,
                updatedAt: serverTimestamp()
            },
            { merge: true }
        );

        await addDoc(collection(db, "chatSessions", activeSessionId, "messages"), {
            text,
            senderRole: "customer",
            senderName: currentCustomerName,
            createdAt: serverTimestamp()
        });
    } catch (err) {
        console.error("Lỗi gửi tin nhắn:", err);
    }
};

document.addEventListener("DOMContentLoaded", () => {
    const chatInput = document.getElementById("chatInput");
    if (chatInput) {
        chatInput.addEventListener("keypress", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                window.sendMessage();
            }
        });
    }

    const savedGuestName = localStorage.getItem(GUEST_NAME_KEY);
    if (savedGuestName) {
        currentCustomerName = savedGuestName;
        const guestInput = document.getElementById("guestNameInput");
        if (guestInput) guestInput.placeholder = `Đang chat với tên: ${savedGuestName}`;
    }
});

onAuthStateChanged(auth, async (user) => {
    const guestBar = document.getElementById("chatGuestBar");

    if (user) {
        activeSessionId = `user_${user.uid}`;
        currentCustomerEmail = user.email || "";
        currentCustomerName = user.displayName || user.email.split("@")[0];

        try {
            const snap = await getDoc(doc(db, "users", user.uid));
            if (snap.exists() && snap.data().username) {
                currentCustomerName = snap.data().username;
            }
        } catch (_) {}

        if (guestBar) guestBar.style.display = "none";
    } else {
        activeSessionId = getOrCreateGuestSessionId();
        currentCustomerEmail = "";
        const savedName = localStorage.getItem(GUEST_NAME_KEY);
        if (savedName) currentCustomerName = savedName;
        if (guestBar) guestBar.style.display = "flex";
    }

    subscribeToSessionMessages(activeSessionId);
});

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}
