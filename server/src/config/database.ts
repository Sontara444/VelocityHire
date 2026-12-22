import mongoose from 'mongoose'

export async function connectDB(): Promise<void> {
  mongoose.connection.on('connected', () => {
    console.log('MongoDB connected')
  })

  mongoose.connection.on('error', (err) => {
    console.error('MongoDB error:', err)
  })

  mongoose.connection.on('disconnected', () => {
    console.log('MongoDB disconnected')
  })

  process.on('SIGINT', async () => {
    await mongoose.connection.close()
    process.exit(0)
  })

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/velocityhire')
}
