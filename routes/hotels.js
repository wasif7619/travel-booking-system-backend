import express from 'express';
import pool from '../config/database.js';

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

// Get all hotels with filters
router.get('/', async (req, res) => {
  try {
    const { city, minPrice, maxPrice, rating } = req.query;
    let query = `
      SELECT id, name, description, address, city, country, 
             price_per_night, rating, amenities, images, created_at 
      FROM hotels 
      WHERE 1=1
    `;
    const params = [];

    if (city) {
      query += ' AND city LIKE ?';
      params.push(`%${city}%`);
    }

    if (minPrice) {
      query += ' AND price_per_night >= ?';
      params.push(parseFloat(minPrice));
    }

    if (maxPrice) {
      query += ' AND price_per_night <= ?';
      params.push(parseFloat(maxPrice));
    }

    if (rating) {
      query += ' AND rating >= ?';
      params.push(parseFloat(rating));
    }

    query += ' ORDER BY rating DESC, price_per_night ASC';

    const [hotels] = await pool.execute(query, params);
    
    // Parse JSON fields
    const parsedHotels = hotels.map(hotel => ({
      ...hotel,
      amenities: hotel.amenities ? JSON.parse(hotel.amenities) : [],
      images: hotel.images ? JSON.parse(hotel.images) : []
    }));

    res.json(parsedHotels);
  } catch (error) {
    console.error('Get hotels error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get hotel by ID
router.get('/:id', async (req, res) => {
  try {
    const [hotels] = await pool.execute(
      `SELECT id, name, description, address, city, country, 
              price_per_night, rating, amenities, images, created_at 
       FROM hotels 
       WHERE id = ?`,
      [req.params.id]
    );

    if (hotels.length === 0) {
      return res.status(404).json({ message: 'Hotel not found' });
    }

    const hotel = hotels[0];
    // Parse JSON fields
    hotel.amenities = hotel.amenities ? JSON.parse(hotel.amenities) : [];
    hotel.images = hotel.images ? JSON.parse(hotel.images) : [];

    res.json(hotel);
  } catch (error) {
    console.error('Get hotel error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create hotel (for testing)
router.post('/', async (req, res) => {
  try {
    const {
      name,
      description,
      address,
      city,
      country,
      price_per_night,
      rating,
      amenities,
      images
    } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO hotels (name, description, address, city, country, 
                          price_per_night, rating, amenities, images) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        description,
        address,
        city,
        country,
        price_per_night,
        rating,
        JSON.stringify(amenities || []),
        JSON.stringify(images || [])
      ]
    );

    res.status(201).json({
      message: 'Hotel created successfully',
      hotelId: result.insertId
    });
  } catch (error) {
    console.error('Create hotel error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get available cities
router.get('/cities/available', async (req, res) => {
  try {
    const [cities] = await pool.execute(
      'SELECT DISTINCT city, country FROM hotels ORDER BY city'
    );
    res.json(cities);
  } catch (error) {
    console.error('Get cities error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;