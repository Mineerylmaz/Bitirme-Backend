import express from "express";
import pool from "../db.js";
import { verifyToken, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get(
    "/me",
    verifyToken,
    requireRole(["CUSTOMER", "BUSINESS_ADMIN", "STAFF"]),
    async (req, res) => {
        try {
            const [rows] = await pool.query(
                `SELECT id, email, full_name, role, business_id
         FROM users
         WHERE id = ?
         LIMIT 1`,
                [req.user.id]
            );
            res.json(rows[0] ?? null);
        } catch (err) {
            console.error("GET /me error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

/**
 * GET /api/me/appointments?scope=upcoming|past
 * CUSTOMER: kendi randevuları (gelecek/geçmiş)
 */
router.get(
    "/appointments",
    verifyToken,
    requireRole(["CUSTOMER"]),
    async (req, res) => {
        const scope = (req.query.scope || "upcoming").toString();
        const now = new Date();

        const whereTime =
            scope === "past"
                ? "a.start_time < ?"
                : "a.start_time >= ?";

        try {
            const [rows] = await pool.query(
                `
        SELECT
          a.id,
          a.start_time,
          a.end_time,
          a.service_id,
          s.id AS staff_id,
          s.name AS staff_name,
          s.title AS staff_title,
          s.photo_url AS staff_photo_url,
          b.id AS business_id,
          b.name AS business_name,
          bt.code AS business_type_code,
          p.id AS pet_id,
          p.name AS pet_name
        FROM appointments a
        JOIN staff s ON s.id = a.staff_id
        JOIN businesses b ON b.id = s.business_id
        JOIN business_types bt ON bt.id = b.business_type_id
        LEFT JOIN pets p ON p.id = a.pet_id
        WHERE a.customer_id = ?
          AND b.id = ?
          AND ${whereTime}
        ORDER BY a.start_time ${scope === "past" ? "DESC" : "ASC"}
        LIMIT 200
        `,
                [req.user.id, req.user.businessId, now]
            );

            res.json(rows);
        } catch (err) {
            console.error("GET /me/appointments error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

/**
 * FAVORITES (basit MVP)
 * Tablo önerisi:
 * favorites(id, user_id, business_id, staff_id nullable, service_id nullable, created_at)
 */
router.get(
    "/favorites",
    verifyToken,
    requireRole(["CUSTOMER"]),
    async (req, res) => {
        try {
            const [rows] = await pool.query(
                `
        SELECT
          f.id,
          f.staff_id,
          s.name AS staff_name,
          s.title AS staff_title,
          s.photo_url AS staff_photo_url,
          f.service_id,
          f.created_at
        FROM favorites f
        LEFT JOIN staff s ON s.id = f.staff_id
        WHERE f.user_id = ? AND f.business_id = ?
        ORDER BY f.created_at DESC
        LIMIT 300
        `,
                [req.user.id, req.user.businessId]
            );
            res.json(rows);
        } catch (err) {
            console.error("GET /me/favorites error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

router.post(
    "/favorites",
    verifyToken,
    requireRole(["CUSTOMER"]),
    async (req, res) => {
        const { staffId, serviceId } = req.body;
        if (!staffId && !serviceId) {
            return res.status(400).json({ error: "staffId veya serviceId gerekli" });
        }

        try {
            // aynı favori tekrar eklenmesin
            const [exist] = await pool.query(
                `SELECT id FROM favorites WHERE user_id=? AND business_id=? AND IFNULL(staff_id,0)=IFNULL(?,0) AND IFNULL(service_id,0)=IFNULL(?,0) LIMIT 1`,
                [req.user.id, req.user.businessId, staffId ?? null, serviceId ?? null]
            );
            if (exist.length) return res.status(200).json({ id: exist[0].id });

            const [r] = await pool.query(
                `INSERT INTO favorites (user_id, business_id, staff_id, service_id)
         VALUES (?, ?, ?, ?)`,
                [req.user.id, req.user.businessId, staffId ?? null, serviceId ?? null]
            );

            res.status(201).json({ id: r.insertId });
        } catch (err) {
            console.error("POST /me/favorites error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

router.delete(
    "/favorites/:id",
    verifyToken,
    requireRole(["CUSTOMER"]),
    async (req, res) => {
        try {
            await pool.query(
                `DELETE FROM favorites WHERE id=? AND user_id=? AND business_id=?`,
                [req.params.id, req.user.id, req.user.businessId]
            );
            res.json({ ok: true });
        } catch (err) {
            console.error("DELETE /me/favorites error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

export default router;
