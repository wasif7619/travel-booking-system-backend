import express from 'express';
import pool from '../config/database.js';
import jwt from 'jsonwebtoken';

const router = express.Router();

// Helper function to verify JWT token
const verifyToken = (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret');
    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

// Create payment
router.post('/create', verifyToken, async (req, res) => {
  try {
    const { bookingId, amount, paymentMethod } = req.body;
    const userId = req.user.userId;

    // Validate required fields
    if (!bookingId || !amount) {
      return res.status(400).json({ message: 'Booking ID and amount are required' });
    }

    // Check if booking exists and belongs to user
    const [bookings] = await pool.execute(
      'SELECT * FROM bookings WHERE id = ? AND user_id = ?',
      [bookingId, userId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const booking = bookings[0];

    // Check if booking is already paid
    if (booking.payment_status === 'paid') {
      return res.status(400).json({ message: 'Booking is already paid' });
    }

    // Generate a mock transaction ID
    const transactionId = 'txn_' + Math.random().toString(36).substr(2, 9);

    // Create payment record
    const [paymentResult] = await pool.execute(
      `INSERT INTO payments (booking_id, amount, payment_method, transaction_id, status) 
       VALUES (?, ?, ?, ?, 'success')`,
      [bookingId, amount, paymentMethod || 'card', transactionId]
    );

    // Update booking payment status
    await pool.execute(
      'UPDATE bookings SET payment_status = "paid", status = "confirmed" WHERE id = ?',
      [bookingId]
    );

    res.json({
      message: 'Payment successful',
      paymentId: paymentResult.insertId,
      transactionId: transactionId,
      status: 'success'
    });
  } catch (error) {
    console.error('Create payment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get payment history for user
router.get('/history', verifyToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const [payments] = await pool.execute(
      `SELECT p.*, b.type, b.hotel_id, b.flight_id, h.name as hotel_name, 
              f.airline, f.flight_number
       FROM payments p
       JOIN bookings b ON p.booking_id = b.id
       LEFT JOIN hotels h ON b.hotel_id = h.id
       LEFT JOIN flights f ON b.flight_id = f.id
       WHERE b.user_id = ?
       ORDER BY p.created_at DESC`,
      [userId]
    );

    res.json(payments);
  } catch (error) {
    console.error('Get payment history error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;