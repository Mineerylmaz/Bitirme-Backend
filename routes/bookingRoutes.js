// routes/bookingRoutes.js
import express from "express";
import pool from "../db.js";
import { verifyToken, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

/**
 * Belirli bir işletmenin personel listesi
 * GET /api/booking/staff?businessId=1
 */
router.get("/staff", async (req, res) => {
    const { businessId } = req.query;
    if (!businessId) {
        return res.status(400).json({ error: "businessId zorunlu" });
    }

    try {
        const [rows] = await pool.query(
            `SELECT id, name, title
       FROM staff
       WHERE business_id = ?`,
            [businessId]
        );

        return res.json(rows);
    } catch (err) {
        console.error("GET /staff error:", err);
        return res.status(500).json({ error: "Sunucu hatası" });
    }
});
router.get(
    "/my-staff",
    verifyToken,
    requireRole(["BUSINESS_ADMIN"]),
    async (req, res) => {
        const businessId = req.user.businessId; // token'dan geliyor

        try {
            const [rows] = await pool.query(
                `SELECT id, business_id, name, title
         FROM staff
         WHERE business_id = ?`,
                [businessId]
            );
            return res.json(rows);
        } catch (err) {
            console.error("GET /my-staff error:", err);
            return res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);
router.get(
    "/my-customers-grid",
    verifyToken,
    requireRole(["BUSINESS_ADMIN"]),
    async (req, res) => {
        const businessId = req.user.businessId;

        try {
            // Bu işletmede randevusu olan müşteri listesi
            const [rows] = await pool.query(
                `
        SELECT 
          u.id AS customer_id,
          u.email AS customer_email,
          GROUP_CONCAT(DISTINCT p.name ORDER BY p.name SEPARATOR ', ') AS pet_names,
          COUNT(DISTINCT a.id) AS appointment_count
        FROM appointments a
        JOIN staff s ON s.id = a.staff_id
        JOIN users u ON u.id = a.customer_id
        LEFT JOIN pets p ON p.owner_id = u.id
        WHERE s.business_id = ?
        GROUP BY u.id, u.email
        ORDER BY appointment_count DESC
        LIMIT 500
        `,
                [businessId]
            );

            res.json(rows);
        } catch (err) {
            console.error("GET /my-customers-grid error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

router.get(
    "/my-appointments",
    verifyToken,
    requireRole(["BUSINESS_ADMIN", "STAFF"]),
    async (req, res) => {
        const businessId = req.user.businessId;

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
          u.id AS customer_id,
          u.email AS customer_email,
          p.id AS pet_id,
          p.name AS pet_name
        FROM appointments a
        JOIN staff s ON s.id = a.staff_id
        JOIN users u ON u.id = a.customer_id
        LEFT JOIN pets p ON p.id = a.pet_id
        WHERE s.business_id = ?
        ORDER BY a.start_time DESC
        LIMIT 200
        `,
                [businessId]
            );

            res.json(rows);
        } catch (err) {
            console.error("GET /my-appointments error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);

router.post(
    "/staff",
    verifyToken,
    requireRole(["BUSINESS_ADMIN"]),
    async (req, res) => {
        const businessId = req.user.businessId;
        const { name, title, photoUrl, phone, email, bio } = req.body;

        if (!name) return res.status(400).json({ error: "name zorunlu" });

        try {
            const [result] = await pool.query(
                `
        INSERT INTO staff (business_id, name, title, photo_url, phone, email, bio)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
                [businessId, name, title || null, photoUrl || null, phone || null, email || null, bio || null]
            );

            const [rows] = await pool.query(
                `SELECT id, business_id, name, title, photo_url, phone, email, bio FROM staff WHERE id = ?`,
                [result.insertId]
            );

            res.status(201).json(rows[0]);
        } catch (err) {
            console.error("POST /staff error:", err);
            res.status(500).json({ error: "Personel eklenemedi" });
        }
    }
);

/**
 * Müşterinin evcil hayvanları
 * GET /api/booking/pets?ownerId=123
 */
router.get(
    "/my-pets",
    verifyToken,
    requireRole(["CUSTOMER"]),
    async (req, res) => {
        const ownerId = req.user.id;

        try {
            const [rows] = await pool.query(
                `SELECT id, name, species, breed, color, birth_date
         FROM pets
         WHERE owner_id = ?`,
                [ownerId]
            );
            res.json(rows);
        } catch (err) {
            console.error("GET /my-pets error:", err);
            res.status(500).json({ error: "Sunucu hatası" });
        }
    }
);



router.post("/appointments", verifyToken, async (req, res) => {
    const { staffId, serviceId, petId, startTime, endTime } = req.body;

    // customerId asla body'den gelmesin
    const customerId = req.user.id;
    const businessId = req.user.businessId;

    if (!staffId || !serviceId || !startTime || !endTime) {
        return res.status(400).json({ error: "Eksik alanlar var" });
    }

    try {
        // 1) bu user gerçekten bu business'ın user'ı mı?
        const [urows] = await pool.query(
            `SELECT id FROM users WHERE id = ? AND business_id = ? LIMIT 1`,
            [customerId, businessId]
        );
        if (!urows.length) return res.status(403).json({ error: "Erişim yok" });

        // 2) staff bu business'a ait mi?
        const [srows] = await pool.query(
            `SELECT id FROM staff WHERE id = ? AND business_id = ? LIMIT 1`,
            [staffId, businessId]
        );
        if (!srows.length) return res.status(400).json({ error: "Geçersiz personel" });

        // 3) business type nedir?
        const [brows] = await pool.query(
            `SELECT bt.code AS business_type_code
       FROM businesses b
       JOIN business_types bt ON bt.id = b.business_type_id
       WHERE b.id = ? LIMIT 1`,
            [businessId]
        );
        const type = brows?.[0]?.business_type_code;

        // 4) pet kuralı
        if (type === "VET") {
            if (!petId) return res.status(400).json({ error: "Veteriner için petId zorunlu" });

            // pet bu kullanıcıya mı ait?
            const [prows] = await pool.query(
                `SELECT id FROM pets WHERE id = ? AND owner_id = ? LIMIT 1`,
                [petId, customerId]
            );
            if (!prows.length) return res.status(400).json({ error: "Geçersiz evcil hayvan" });
        } else {
            // kuaför/fizyoterapi vs
            if (petId) return res.status(400).json({ error: "Bu işletme tipinde pet seçilemez" });
        }

        // 5) conflict
        const [conflict] = await pool.query(
            `SELECT id FROM appointments
       WHERE staff_id = ?
       AND start_time < ?
       AND end_time > ?`,
            [staffId, endTime, startTime]
        );
        if (conflict.length > 0) return res.status(409).json({ error: "Bu saat dolu" });

        // 6) insert (petId VET dışı ise null)
        await pool.query(
            `INSERT INTO appointments (customer_id, staff_id, service_id, pet_id, start_time, end_time)
       VALUES (?, ?, ?, ?, ?, ?)`,
            [customerId, staffId, serviceId, type === "VET" ? petId : null, startTime, endTime]
        );

        res.status(201).json({ message: "Randevu oluşturuldu" });
    } catch (err) {
        console.error("POST appointment error:", err);
        res.status(500).json({ error: "Randevu oluşturulamadı" });
    }
});





export default router;
