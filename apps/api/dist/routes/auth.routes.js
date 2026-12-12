"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const authService_js_1 = require("../services/authService.js");
const auth_js_1 = require("../middleware/auth.js");
const validate_js_1 = require("../middleware/validate.js");
const router = (0, express_1.Router)();
// Validation schemas
const loginSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email('Invalid email'),
        password: zod_1.z.string().min(6, 'Password must be at least 6 characters'),
    }),
});
const registerSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email('Invalid email'),
        password: zod_1.z.string().min(6, 'Password must be at least 6 characters'),
        name: zod_1.z.string().min(2, 'Name must be at least 2 characters'),
        // Sengaja tidak ada field `role` di sini: endpoint ini publik (tanpa
        // `authenticate`), jadi kalau klien boleh kirim role sendiri, siapa
        // pun bisa daftar sebagai 'admin' langsung lewat request mentah.
        // Semua akun baru selalu dibuat sebagai 'viewer' -- lihat authService.register().
    }),
});
const refreshSchema = zod_1.z.object({
    body: zod_1.z.object({
        refreshToken: zod_1.z.string(),
    }),
});
const changePasswordSchema = zod_1.z.object({
    body: zod_1.z.object({
        currentPassword: zod_1.z.string().min(1, 'Current password is required'),
        newPassword: zod_1.z.string().min(6, 'New password must be at least 6 characters'),
    }),
});
// Routes
router.post('/register', (0, validate_js_1.validate)(registerSchema), async (req, res, next) => {
    try {
        // Pakai field satu-satu, BUKAN `req.body` mentah: `validate()` cuma
        // memvalidasi, tidak mengganti req.body dengan hasil parse Zod yang
        // sudah di-strip (lihat middleware/validate.ts) -- jadi kalau di sini
        // diteruskan req.body apa adanya, klien tetap bisa menyelipkan field
        // `role: "admin"` sendiri walau sudah dihapus dari registerSchema.
        const { email, password, name } = req.body;
        const user = await authService_js_1.authService.register({ email, password, name });
        res.status(201).json({ success: true, data: user });
    }
    catch (error) {
        next(error);
    }
});
router.post('/login', (0, validate_js_1.validate)(loginSchema), async (req, res, next) => {
    try {
        const { email, password } = req.body;
        const result = await authService_js_1.authService.login(email, password);
        res.json({ success: true, data: result });
    }
    catch (error) {
        next(error);
    }
});
router.post('/logout', auth_js_1.authenticate, async (req, res, next) => {
    try {
        const { refreshToken } = req.body;
        await authService_js_1.authService.logout(req.user.userId, refreshToken);
        res.json({ success: true, message: 'Logged out successfully' });
    }
    catch (error) {
        next(error);
    }
});
router.post('/refresh', (0, validate_js_1.validate)(refreshSchema), async (req, res, next) => {
    try {
        const { refreshToken } = req.body;
        const result = await authService_js_1.authService.refresh(refreshToken);
        res.json({ success: true, data: result });
    }
    catch (error) {
        next(error);
    }
});
router.get('/me', auth_js_1.authenticate, async (req, res, next) => {
    try {
        const profile = await authService_js_1.authService.getProfile(req.user.userId);
        res.json({ success: true, data: profile });
    }
    catch (error) {
        next(error);
    }
});
// Ganti password sendiri -- siapa pun yang login boleh, tidak perlu admin.
// Tidak pakai req.body mentah (sama alasannya dgn /register di atas):
// destructure field yang dipakai saja.
router.put('/change-password', auth_js_1.authenticate, (0, validate_js_1.validate)(changePasswordSchema), async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;
        await authService_js_1.authService.changePassword(req.user.userId, currentPassword, newPassword);
        res.json({ success: true, message: 'Password changed successfully' });
    }
    catch (error) {
        next(error);
    }
});
exports.default = router;
//# sourceMappingURL=auth.routes.js.map