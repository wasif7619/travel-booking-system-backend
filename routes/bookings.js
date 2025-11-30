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

// Get user's bookings
router.get('/user', verifyToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const [bookings] = await pool.execute(
      `SELECT b.*, h.name as hotel_name, h.images as hotel_images,
              f.airline, f.flight_number, f.departure_city, f.arrival_city
       FROM bookings b
       LEFT JOIN hotels h ON b.hotel_id = h.id
       LEFT JOIN flights f ON b.flight_id = f.id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      [userId]
    );

    // Parse JSON fields and format response
    const formattedBookings = bookings.map(booking => ({
      id: booking.id,
      type: booking.type,
      status: booking.status,
      payment_status: booking.payment_status,
      total_price: booking.total_price,
      guests: booking.guests,
      check_in_date: booking.check_in_date,
      check_out_date: booking.check_out_date,
      created_at: booking.created_at,
      hotel: booking.hotel_id ? {
        id: booking.hotel_id,
        name: booking.hotel_name,
        images: booking.hotel_images ? JSON.parse(booking.hotel_images) : []
      } : null,
      flight: booking.flight_id ? {
        id: booking.flight_id,
        airline: booking.airline,
        flight_number: booking.flight_number,
        departure_city: booking.departure_city,
        arrival_city: booking.arrival_city
      } : null
    }));

    res.json(formattedBookings);
  } catch (error) {
    console.error('Get user bookings error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create hotel booking
router.post('/hotel', verifyToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { hotelId, checkInDate, checkOutDate, guests, totalPrice } = req.body;

    // Validate required fields
    if (!hotelId || !checkInDate || !checkOutDate || !guests || !totalPrice) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    // Check if hotel exists
    const [hotels] = await pool.execute(
      'SELECT id FROM hotels WHERE id = ?',
      [hotelId]
    );

    if (hotels.length === 0) {
      return res.status(404).json({ message: 'Hotel not found' });
    }

    // Create booking
    const [result] = await pool.execute(
      `INSERT INTO bookings (user_id, type, hotel_id, check_in_date, check_out_date, guests, total_price) 
       VALUES (?, 'hotel', ?, ?, ?, ?, ?)`,
      [userId, hotelId, checkInDate, checkOutDate, guests, totalPrice]
    );

    res.status(201).json({
      message: 'Hotel booking created successfully',
      bookingId: result.insertId
    });
  } catch (error) {
    console.error('Create hotel booking error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create flight booking
router.post('/flight', verifyToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { flightId, passengers, totalPrice } = req.body;

    // Validate required fields
    if (!flightId || !passengers || !totalPrice) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    // Check if flight exists and has available seats
    const [flights] = await pool.execute(
      'SELECT id, available_seats FROM flights WHERE id = ?',
      [flightId]
    );

    if (flights.length === 0) {
      return res.status(404).json({ message: 'Flight not found' });
    }

    const flight = flights[0];
    if (flight.available_seats < passengers) {
      return res.status(400).json({ message: 'Not enough available seats' });
    }

    // Create booking
    const [result] = await pool.execute(
      `INSERT INTO bookings (user_id, type, flight_id, guests, total_price) 
       VALUES (?, 'flight', ?, ?, ?)`,
      [userId, flightId, passengers, totalPrice]
    );

    // Update available seats
    await pool.execute(
      'UPDATE flights SET available_seats = available_seats - ? WHERE id = ?',
      [passengers, flightId]
    );

    res.status(201).json({
      message: 'Flight booking created successfully',
      bookingId: result.insertId
    });
  } catch (error) {
    console.error('Create flight booking error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Cancel booking
router.put('/:id/cancel', verifyToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const bookingId = req.params.id;

    // Check if booking exists and belongs to user
    const [bookings] = await pool.execute(
      'SELECT * FROM bookings WHERE id = ? AND user_id = ?',
      [bookingId, userId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const booking = bookings[0];

    // Check if booking can be cancelled
    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Booking is already cancelled' });
    }

    // Update booking status
    await pool.execute(
      'UPDATE bookings SET status = "cancelled" WHERE id = ?',
      [bookingId]
    );

    // If it's a flight booking, restore available seats
    if (booking.type === 'flight' && booking.flight_id) {
      await pool.execute(
        'UPDATE flights SET available_seats = available_seats + ? WHERE id = ?',
        [booking.guests, booking.flight_id]
      );
    }

    res.json({ message: 'Booking cancelled successfully' });
  } catch (error) {
    console.error('Cancel booking error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;