// server.js
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pool from "./db.js";
import businessRoutes from "./routes/businessRoutes.js";
import publicRoutes from "./routes/publicRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import petRoutes from "./routes/petRoutes.js";
import meRoutes from "./routes/meRoutes.js";


dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use("/api", businessRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/auth", authRoutes);

app.use("/api/me", meRoutes);

app.use("/api/booking", bookingRoutes);



app.use("/api/pets", petRoutes);


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log("Backend running on port", PORT);
});
