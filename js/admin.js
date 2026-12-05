import { auth, db, ADMIN_EMAILS } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    collection,
    doc,
    getDoc,
    setDoc,
    addDoc,
    query,
    orderBy,
    onSnapshot,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let selectedSessionId = null;
let unsubscribeSessionMsgs = null;
let adminDisplayName = "Lễ tân Cát Bà Glow";

function formatDateTime(ts) {
    if (!ts || !ts.toDate) return "";
    const d = ts.toDate();
    return d.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit"
    });
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

onAuthStateChanged(auth, async (user) => {
    const guardOverlay = document.getElementById("adminGuardOverlay");
    const guardStatus = document.getElementById("adminGuardStatus");

    if (!user) {
        if (guardStatus) guardStatus.textContent = "Bạn chưa đăng nhập. Đang chuyển tới trang đăng nhập...";
        setTimeout(() => {
            window.location.href = "login.html";
        }, 800);
        return;
    }

    const emailLower = (user.email || "").toLowerCase();
    let isAuthorizedAdmin = ADMIN_EMAILS.includes(emailLower);

    try {
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
            const uData = userSnap.data();
            if (uData.role === "admin") isAuthorizedAdmin = true;
            if (uData.username) adminDisplayName = uData.username;
        }

        if (!isAuthorizedAdmin) {
            if (guardStatus) {
                guardStatus.innerHTML = `<span class="text-danger fw-bold">Tài khoản (${escapeHtml(user.email || "")}) không có quyền quản trị viên.</span>`;
            }
            return;
        }

        // Đảm bảo tài khoản admin luôn có role: "admin" trên Firestore
        await setDoc(userRef, {
            username: adminDisplayName,
            email: user.email,
            role: "admin",
            updatedAt: serverTimestamp()
        }, { merge: true });

        const adminNameLabel = document.getElementById("adminNameLabel");
        if (adminNameLabel) adminNameLabel.textContent = `${adminDisplayName} (${user.email})`;

        if (guardOverlay) guardOverlay.classList.add("d-none");
        listenToAllChatSessions();
    } catch (err) {
        console.error("Lỗi xác minh quyền admin:", err);
        if (isAuthorizedAdmin) {
            if (guardOverlay) guardOverlay.classList.add("d-none");
            listenToAllChatSessions();
        } else if (guardStatus) {
            guardStatus.textContent = "Không thể xác minh quyền quản trị. Vui lòng kiểm tra lại kết nối.";
        }
    }
});

function listenToAllChatSessions() {
    const sessionListEl = document.getElementById("sessionList");
    const sessionsQuery = query(collection(db, "chatSessions"), orderBy("updatedAt", "desc"));

    onSnapshot(sessionsQuery, (snapshot) => {
        if (!sessionListEl) return;

        if (snapshot.empty) {
            sessionListEl.innerHTML = `<div class="p-4 text-center text-muted small">Chưa có cuộc hội thoại nào từ khách hàng.</div>`;
            return;
        }

        sessionListEl.innerHTML = "";
        snapshot.forEach((docSnap) => {
            const s = docSnap.data();
            const sid = docSnap.id;
            const isActive = sid === selectedSessionId;

            const item = document.createElement("div");
            item.className = `session-item ${isActive ? "active" : ""}`;
            item.innerHTML = `
                <div class="overflow-hidden">
                    <div class="fw-bold text-dark text-truncate">
                        ${escapeHtml(s.customerName || "Khách truy cập")}
                        ${s.unreadByAdmin ? `<span class="badge bg-danger ms-1">Mới</span>` : ""}
                    </div>
                    <div class="small text-muted text-truncate">${escapeHtml(s.lastMessage || "")}</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">${escapeHtml(s.customerEmail || sid)}</div>
                </div>
                <div class="text-muted text-nowrap" style="font-size: 0.72rem;">
                    ${formatDateTime(s.updatedAt)}
                </div>
            `;
            item.addEventListener("click", () => selectChatSession(sid, s));
            sessionListEl.appendChild(item);
        });
    }, (err) => {
        console.error("Lỗi tải danh sách hội thoại:", err);
        if (sessionListEl) {
            sessionListEl.innerHTML = `<div class="p-4 text-center text-danger small">Không tải được danh sách tin nhắn. Vui lòng kiểm tra Firestore Rules.</div>`;
        }
    });
}

async function selectChatSession(sessionId, sessionData) {
    selectedSessionId = sessionId;

    const wrapper = document.getElementById("adminWrapper");
    if (wrapper) wrapper.classList.add("has-active-session");

    const titleEl = document.getElementById("activeCustomerName");
    const subEl = document.getElementById("activeCustomerMeta");
    const replyInput = document.getElementById("adminReplyInput");
    const replyBtn = document.getElementById("adminReplyBtn");

    if (titleEl) titleEl.textContent = sessionData.customerName || "Khách truy cập";
    if (subEl) {
        subEl.textContent = `${sessionData.customerEmail || sessionId} • Đang xem: ${sessionData.pageTitle || "Website"}`;
    }
    if (replyInput) replyInput.disabled = false;
    if (replyBtn) replyBtn.disabled = false;

    if (sessionData.unreadByAdmin) {
        await setDoc(doc(db, "chatSessions", sessionId), { unreadByAdmin: false }, { merge: true });
    }

    if (unsubscribeSessionMsgs) {
        unsubscribeSessionMsgs();
    }

    const msgsContainer = document.getElementById("adminMessages");
    const q = query(collection(db, "chatSessions", sessionId, "messages"), orderBy("createdAt", "asc"));

    unsubscribeSessionMsgs = onSnapshot(q, (snapshot) => {
        if (!msgsContainer) return;
        msgsContainer.innerHTML = "";

        if (snapshot.empty) {
            msgsContainer.innerHTML = `<div class="text-center text-muted small my-auto">Chưa có nội dung tin nhắn.</div>`;
            return;
        }

        snapshot.forEach((docSnap) => {
            const m = docSnap.data();
            const isAdmin = m.senderRole === "admin";
            const bubble = document.createElement("div");
            bubble.className = `admin-msg ${isAdmin ? "from-admin" : "from-customer"}`;
            bubble.innerHTML = `
                <div>${escapeHtml(m.text || "")}</div>
                <div class="small opacity-75 mt-1" style="font-size: 0.7rem;">
                    ${escapeHtml(m.senderName || (isAdmin ? "Admin" : "Khách"))} • ${formatDateTime(m.createdAt)}
                </div>
            `;
            msgsContainer.appendChild(bubble);
        });

        msgsContainer.scrollTop = msgsContainer.scrollHeight;
    });
}

async function sendAdminReply() {
    const input = document.getElementById("adminReplyInput");
    if (!input || !selectedSessionId) return;

    const text = input.value.trim();
    if (!text) return;

    input.value = "";

    try {
        await addDoc(collection(db, "chatSessions", selectedSessionId, "messages"), {
            text,
            senderRole: "admin",
            senderName: adminDisplayName,
            createdAt: serverTimestamp()
        });

        await setDoc(
            doc(db, "chatSessions", selectedSessionId),
            {
                lastMessage: text,
                lastSenderRole: "admin",
                unreadByAdmin: false,
                updatedAt: serverTimestamp()
            },
            { merge: true }
        );
    } catch (err) {
        console.error("Lỗi gửi phản hồi admin:", err);
        alert("Không gửi được tin nhắn. Vui lòng kiểm tra kết nối hoặc Firestore Rules.");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const replyBtn = document.getElementById("adminReplyBtn");
    const replyInput = document.getElementById("adminReplyInput");
    const backBtn = document.getElementById("mobileBackSessionsBtn");
    const logoutBtn = document.getElementById("adminLogoutBtn");

    if (replyBtn) replyBtn.addEventListener("click", sendAdminReply);
    if (replyInput) {
        replyInput.addEventListener("keypress", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                sendAdminReply();
            }
        });
    }
    if (backBtn) {
        backBtn.addEventListener("click", () => {
            const wrapper = document.getElementById("adminWrapper");
            if (wrapper) wrapper.classList.remove("has-active-session");
        });
    }
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
            await signOut(auth);
            window.location.href = "login.html";
        });
    }
});
