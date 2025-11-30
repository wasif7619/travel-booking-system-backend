import express from 'express';
import pool from '../config/database.js';

const router = express.Router();

// Get all flights with filters
router.get('/', async (req, res) => {
  try {
    const { departure, arrival, maxPrice } = req.query;
    let query = `
      SELECT id, airline, flight_number, departure_city, arrival_city,
             departure_time, arrival_time, price, available_seats, created_at
      FROM flights 
      WHERE 1=1
    `;
    const params = [];

    if (departure) {
      query += ' AND departure_city LIKE ?';
      params.push(`%${departure}%`);
    }

    if (arrival) {
      query += ' AND arrival_city LIKE ?';
      params.push(`%${arrival}%`);
    }

    if (maxPrice) {
      query += ' AND price <= ?';
      params.push(parseFloat(maxPrice));
    }

    query += ' ORDER BY departure_time ASC, price ASC';

    const [flights] = await pool.execute(query, params);
    res.json(flights);
  } catch (error) {
    console.error('Get flights error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get flight by ID
router.get('/:id', async (req, res) => {
  try {
    const [flights] = await pool.execute(
      `SELECT id, airline, flight_number, departure_city, arrival_city,
              departure_time, arrival_time, price, available_seats, created_at
       FROM flights 
       WHERE id = ?`,
      [req.params.id]
    );

    if (flights.length === 0) {
      return res.status(404).json({ message: 'Flight not found' });
    }

    res.json(flights[0]);
  } catch (error) {
    console.error('Get flight error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create flight (for testing)
router.post('/', async (req, res) => {
  try {
    const {
      airline,
      flight_number,
      departure_city,
      arrival_city,
      departure_time,
      arrival_time,
      price,
      available_seats
    } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO flights (airline, flight_number, departure_city, arrival_city,
                           departure_time, arrival_time, price, available_seats) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        airline,
        flight_number,
        departure_city,
        arrival_city,
        departure_time,
        arrival_time,
        price,
        available_seats
      ]
    );

    res.status(201).json({
      message: 'Flight created successfully',
      flightId: result.insertId
    });
  } catch (error) {
    console.error('Create flight error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;