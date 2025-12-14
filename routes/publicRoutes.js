// routes/publicRoutes.js
import express from "express";
import pool from "../db.js";

const router = express.Router();

router.get("/app-config", async (req, res) => {
    const { slug } = req.query;
    if (!slug) return res.status(400).json({ error: "slug gerekli" });

    try {
        const [rows] = await pool.query(
            `SELECT 
  b.id,
  b.name,
  b.logo_url,
  b.primary_color,
  b.accent_color,
  b.hero_icon,
  bt.code AS business_type_code,
  bt.name AS business_type_name
FROM businesses b
JOIN business_types bt ON b.business_type_id = bt.id
WHERE b.slug = ?
LIMIT 1;
`,
            [slug]
        );

        if (!rows.length) return res.status(404).json({ error: "İşletme bulunamadı" });

        const biz = rows[0];
        res.json({
            businessId: biz.id,
            businessName: biz.name,
            slug: biz.slug,
            businessTypeCode: biz.business_type_code, // 'VET' ya da 'BARBER'
            businessTypeName: biz.business_type_name,
        });
    } catch (err) {
        console.error("app-config error:", err);
        res.status(500).json({ error: "Sunucu hatası" });
    }
});

export default router;
