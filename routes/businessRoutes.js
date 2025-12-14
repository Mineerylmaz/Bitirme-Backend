// routes/businessRoutes.js
import express from "express";
import pool from "../db.js";

const router = express.Router();

// Tüm business types (VET, BARBER, PHYSIO vs.)
router.get("/business-types", async (req, res) => {
    try {
        const [rows] = await pool.query("SELECT id, code, name FROM business_types");
        res.json(rows);
    } catch (err) {
        console.error("business-types error:", err);
        res.status(500).json({ error: "Server error" });
    }
});

// Belirli türe göre işletmeler ?type=VET
router.get("/businesses", async (req, res) => {
    const { type } = req.query; // 'VET' / 'BARBER' / 'PHYSIO'

    try {
        let query = `
      SELECT b.id, b.name, b.address, b.phone, bt.code AS business_type_code
      FROM businesses b
      JOIN business_types bt ON b.business_type_id = bt.id
    `;
        const params = [];

        if (type) {
            query += " WHERE bt.code = ?";
            params.push(type);
        }

        const [rows] = await pool.query(query, params);
        res.json(rows);
    } catch (err) {
        console.error("businesses error:", err);
        res.status(500).json({ error: "Server error" });
    }
});

export default router;
