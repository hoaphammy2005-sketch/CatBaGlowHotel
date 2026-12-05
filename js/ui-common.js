import { auth, db, ADMIN_EMAILS } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

window.togglePhoneMenu = function () {
    const menu = document.getElementById("phoneMenu");
    if (menu) {
        menu.classList.toggle("show");
    }
};

document.addEventListener("click", (event) => {
    const menu = document.getElementById("phoneMenu");
    const phoneBtn = document.querySelector(".btn-phone");
    if (menu && phoneBtn && !menu.contains(event.target) && !phoneBtn.contains(event.target)) {
        menu.classList.remove("show");
    }
});

document.addEventListener("DOMContentLoaded", () => {
    const carousels = document.querySelectorAll(".carousel");
    carousels.forEach((carousel) => {
        const thumbs = carousel.querySelectorAll(".custom-thumb-indicators img");
        if (!thumbs.length) return;

        thumbs.forEach((img, idx) => {
            img.classList.toggle("active", idx === 0);
        });

        carousel.addEventListener("slid.bs.carousel", (e) => {
            thumbs.forEach((img, idx) => {
                img.classList.toggle("active", idx === e.to);
            });
        });
    });

    const zoomableImages = document.querySelectorAll(
        ".hotel-gallery-img, .detail-carousel-img, .full-poster-img, .cross-sell-room-img, .tour-carousel .carousel-item img"
    );

    if (zoomableImages.length > 0) {
        const overlay = document.createElement("div");
        overlay.className = "image-lightbox-overlay";
        overlay.innerHTML = `
            <button type="button" class="image-lightbox-close" aria-label="Đóng ảnh">&times;</button>
            <img src="" alt="Xem ảnh phóng to">
        `;
        document.body.appendChild(overlay);

        const overlayImg = overlay.querySelector("img");
        const closeBtn = overlay.querySelector(".image-lightbox-close");

        zoomableImages.forEach((img) => {
            img.addEventListener("click", () => {
                overlayImg.src = img.src;
                overlayImg.alt = img.alt || "Ảnh chi tiết";
                overlay.classList.add("show");
            });
        });

        const closeOverlay = () => overlay.classList.remove("show");
        overlay.addEventListener("click", closeOverlay);
        closeBtn.addEventListener("click", closeOverlay);
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") closeOverlay();
        });
    }
});

onAuthStateChanged(auth, async (user) => {
    const accountDropdown = document.getElementById("accountDropdown");
    const accountMenu = document.getElementById("accountDropdownMenu");
    if (!accountDropdown || !accountMenu) return;

    if (user) {
        const emailLower = (user.email || "").toLowerCase();
        let displayName = user.displayName || (user.email ? user.email.split("@")[0] : "Tài khoản");
        let isAdmin = ADMIN_EMAILS.includes(emailLower);

        try {
            const userSnap = await getDoc(doc(db, "users", user.uid));
            if (userSnap.exists()) {
                const data = userSnap.data();
                if (data.username) displayName = data.username;
                if (data.role === "admin") isAdmin = true;
            }
        } catch (err) {
            console.warn("Đang dùng thông tin tài khoản xác thực:", err.message);
        }

        accountDropdown.innerHTML = `<i class="fa-solid fa-user-check text-warning me-1"></i> ${escapeHtml(displayName)}`;
        accountMenu.innerHTML = `
            <li class="px-3 py-2 small text-muted border-bottom">${escapeHtml(user.email || "")}</li>
            ${isAdmin ? `
            <li>
                <a class="dropdown-item py-2 fw-bold text-warning" href="admin.html">
                    <i class="fa-solid fa-headset me-2"></i> Trang Quản Trị (Admin)
                </a>
            </li>` : ""}
            <li>
                <button type="button" class="dropdown-item py-2 fw-bold text-danger" id="navLogoutBtn">
                    <i class="fa-solid fa-right-from-bracket me-2"></i> Đăng xuất
                </button>
            </li>
        `;

        const logoutBtn = document.getElementById("navLogoutBtn");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", async () => {
                await signOut(auth);
                window.location.reload();
            });
        }
    }
});

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}
