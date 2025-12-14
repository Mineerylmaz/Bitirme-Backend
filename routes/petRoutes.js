import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import pool from "../db.js";

const router = express.Router();

// ✅ Kullanıcının kendi pet'lerini getir
router.get("/", verifyToken, async (req, res) => {
    const ownerId = req.user.sub; // token içinden

    try {
        const [rows] = await pool.query(
            `SELECT id, name, species, breed, color, birth_date
       FROM pets
       WHERE owner_id = ?`,
            [ownerId]
        );

        return res.json(rows);
    } catch (err) {
        console.error("GET /api/pets error:", err);
        return res.status(500).json({ error: "Sunucu hatası" });
    }
});

// ✅ Yeni pet oluştur
router.post("/", verifyToken, async (req, res) => {
    const ownerId = req.user.sub;
    const { name, species, breed, color, birthDate } = req.body;

    if (!name || !species) {
        return res.status(400).json({ error: "name ve species zorunlu" });
    }

    try {
        const [result] = await pool.query(
            `INSERT INTO pets (owner_id, name, species, breed, color, birth_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
            [ownerId, name, species, breed, color, birthDate]
        );

        const [rows] = await pool.query(
            `SELECT id, owner_id, name, species, breed, color, birth_date
       FROM pets
       WHERE id = ?`,
            [result.insertId]
        );

        return res.status(201).json(rows[0]);
    } catch (err) {
        console.error("POST /api/pets error:", err);
        return res.status(500).json({ error: "Pet oluşturulamadı" });
    }
});

export default router;
