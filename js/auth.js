import { auth, db, ADMIN_EMAILS } from "./firebase-config.js";
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    updateProfile,
    sendEmailVerification,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, setDoc, getDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

function showAlert(elementId, message, isError = true) {
    const alertEl = document.getElementById(elementId);
    if (!alertEl) return;
    alertEl.className = `alert ${isError ? "alert-danger" : "alert-success"} py-2 small`;
    alertEl.textContent = message;
    alertEl.classList.remove("d-none");
}

function mapFirebaseAuthError(code) {
    switch (code) {
        case "auth/invalid-credential":
        case "auth/user-not-found":
        case "auth/wrong-password":
            return "Email hoặc mật khẩu không chính xác.";
        case "auth/email-already-in-use":
            return "Email này đã được đăng ký tài khoản.";
        case "auth/weak-password":
            return "Mật khẩu phải có ít nhất 6 ký tự.";
        case "auth/invalid-email":
            return "Định dạng email không hợp lệ.";
        case "auth/too-many-requests":
            return "Thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.";
        case "auth/network-request-failed":
            return "Lỗi kết nối mạng. Vui lòng kiểm tra Internet.";
        default:
            return `Lỗi xác thực (${code || "unknown"}). Vui lòng thử lại.`;
    }
}

const loginForm = document.getElementById("loginForm");
if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;
        const submitBtn = document.getElementById("loginSubmitBtn");

        submitBtn.disabled = true;
        submitBtn.textContent = "Đang đăng nhập...";

        try {
            const cred = await signInWithEmailAndPassword(auth, email, password);
            const emailLower = (cred.user.email || email).toLowerCase();
            let isAdmin = ADMIN_EMAILS.includes(emailLower);

            try {
                const userRef = doc(db, "users", cred.user.uid);
                const userSnap = await getDoc(userRef);
                if (userSnap.exists() && userSnap.data().role === "admin") {
                    isAdmin = true;
                }
                if (isAdmin) {
                    await setDoc(userRef, {
                        username: cred.user.displayName || "Admin Cát Bà Glow",
                        email: cred.user.email,
                        role: "admin",
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                }
            } catch (fsErr) {
                console.warn("Bỏ qua đồng bộ hồ sơ Firestore:", fsErr.message);
            }

            showAlert("loginAlert", isAdmin ? "Đăng nhập Admin thành công! Đang mở trang quản trị..." : "Đăng nhập thành công! Đang chuyển hướng...", false);
            setTimeout(() => {
                window.location.href = isAdmin ? "admin.html" : "index.html";
            }, 500);
        } catch (err) {
            showAlert("loginAlert", mapFirebaseAuthError(err.code), true);
            submitBtn.disabled = false;
            submitBtn.textContent = "Đăng nhập";
        }
    });
}

const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
if (forgotPasswordBtn) {
    forgotPasswordBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        const email = document.getElementById("loginEmail").value.trim();
        if (!email) {
            showAlert("loginAlert", "Vui lòng nhập email của bạn vào ô bên trên rồi nhấn Quên mật khẩu.", true);
            return;
        }
        try {
            await sendPasswordResetEmail(auth, email);
            showAlert("loginAlert", "Đã gửi email đặt lại mật khẩu! Vui lòng kiểm tra hộp thư (cả mục Spam).", false);
        } catch (err) {
            showAlert("loginAlert", mapFirebaseAuthError(err.code), true);
        }
    });
}

const registerForm = document.getElementById("registerForm");
if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const username = document.getElementById("regUsername").value.trim();
        const email = document.getElementById("regEmail").value.trim();
        const password = document.getElementById("regPassword").value;
        const confirmPassword = document.getElementById("regConfirmPassword").value;
        const submitBtn = document.getElementById("regSubmitBtn");

        if (password !== confirmPassword) {
            showAlert("registerAlert", "Mật khẩu xác nhận không khớp.", true);
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = "Đang tạo tài khoản...";

        try {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            await updateProfile(cred.user, { displayName: username });

            const isAdmin = ADMIN_EMAILS.includes(email.toLowerCase());

            try {
                await setDoc(doc(db, "users", cred.user.uid), {
                    username,
                    email,
                    role: isAdmin ? "admin" : "user",
                    createdAt: serverTimestamp()
                });
            } catch (fsErr) {
                console.warn("Lưu hồ sơ Firestore:", fsErr.message);
            }

            try {
                await sendEmailVerification(cred.user);
            } catch (_) {}

            showAlert("registerAlert", "Đăng ký thành công! Đang chuyển hướng...", false);
            setTimeout(() => {
                window.location.href = isAdmin ? "admin.html" : "index.html";
            }, 700);
        } catch (err) {
            showAlert("registerAlert", mapFirebaseAuthError(err.code), true);
            submitBtn.disabled = false;
            submitBtn.textContent = "Đăng ký";
        }
    });
}
