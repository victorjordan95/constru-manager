import request from 'supertest'
import app from '../../app'

describe('works routes', () => {
  it('requires authentication before exposing the works resource', async () => {
    const response = await request(app).get('/works')
    expect(response.status).toBe(401)
  })
})
