// routes/authRoutes.js
import express from "express";
import pool from "../db.js";
import { comparePassword, hashPassword, generateToken } from "../utils/auth.js";

const router = express.Router();


/**
 * (Opsiyonel) Yeni kullanıcı oluşturma
 * Bunu şimdilik sadece test amaçlı kullanırsın, sonra süperadmin paneline taşırız.
 * POST /api/auth/register
 * Body: { email, password, role, businessId }
 */
router.post("/register", async (req, res) => {
    const { email, password, businessId, fullName } = req.body;

    if (!email || !password || !businessId) {
        return res
            .status(400)
            .json({ error: "email, password ve businessId zorunludur" });
    }

    const role = "CUSTOMER";

    try {
        const passwordHash = await hashPassword(password);

        const [result] = await pool.query(
            `INSERT INTO users (email, full_name, password_hash, role, business_id)
       VALUES (?, ?, ?, ?, ?)`,
            [email, fullName || null, passwordHash, role, businessId]
        );

        return res.status(201).json({
            id: result.insertId,
            email,
            fullName,
            role,
            businessId,
        });
    } catch (err) {
        console.error("REGISTER error:", err);
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(400).json({ error: "Bu email zaten kayıtlı" });
        }
        return res.status(500).json({ error: "Sunucu hatası" });
    }
});


/**
 * LOGIN – JWT + bcrypt
 * POST /api/auth/login
 * Body: { email, password, businessId }
 */
router.post("/login", async (req, res) => {
    const { email, password, businessId } = req.body;

    if (!email || !password || !businessId) {
        return res
            .status(400)
            .json({ error: "email, password ve businessId zorunludur" });
    }

    try {
        const [rows] = await pool.query(
            `SELECT 
         u.id,
         u.email,
         u.password_hash,
         u.role,
         u.business_id,
         b.name AS business_name,
         bt.code AS business_type_code,
         bt.name AS business_type_name
       FROM users u
       JOIN businesses b ON u.business_id = b.id
       JOIN business_types bt ON b.business_type_id = bt.id
       WHERE u.email = ? AND u.business_id = ?
       LIMIT 1`,
            [email, businessId]
        );

        if (!rows.length) {
            return res.status(401).json({ error: "Geçersiz e-posta veya şifre" });
        }

        const user = rows[0];

        const isMatch = await comparePassword(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: "Geçersiz e-posta veya şifre" });
        }

        const token = generateToken(user);

        return res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role,
                business: {
                    id: user.business_id,
                    name: user.business_name,
                    businessTypeCode: user.business_type_code,
                    businessTypeName: user.business_type_name,
                },
            },
        });
    } catch (err) {
        console.error("LOGIN error:", err);
        return res.status(500).json({ error: "Sunucu hatası" });
    }
});





export default router;
