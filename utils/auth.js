// utils/auth.js
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const SALT_ROUNDS = 10;

export async function hashPassword(plainPassword) {
    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    return bcrypt.hash(plainPassword, salt);
}

export async function comparePassword(plainPassword, hash) {
    return bcrypt.compare(plainPassword, hash);
}

export function generateToken(user) {
    // user: { id, email, role, business_id }
    const payload = {
        sub: user.id,
        email: user.email,
        role: user.role,
        businessId: user.business_id,
    };

    return jwt.sign(payload, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });
}

export function verifyToken(token) {
    return jwt.verify(token, process.env.JWT_SECRET);
}
