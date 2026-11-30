import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const testAtlasConnection = async () => {
  const customUri = process.argv[2];
  const uri = customUri || process.env.MONGODB_URI;

  console.log('=======================================================');
  console.log('🍃 MongoDB Atlas Cloud Connection Diagnostic Tool');
  console.log('=======================================================');

  if (!uri || !uri.trim()) {
    console.error('❌ Error: No MongoDB Atlas URI provided!');
    console.log('\nUsage:');
    console.log('  node src/scripts/testAtlas.js "mongodb+srv://<user>:<password>@cluster.mongodb.net/teamspace"');
    console.log('  Or define MONGODB_URI=... in server/.env\n');
    console.log('💡 How to get your free MongoDB Atlas URI:');
    console.log('  1. Go to https://www.mongodb.com/cloud/atlas and create a free M0 cluster');
    console.log('  2. Click "Connect" -> "Drivers" -> Node.js');
    console.log('  3. In "Network Access", ensure IP 0.0.0.0/0 (allow access from anywhere) is added');
    console.log('  4. In "Database Access", create a database user with password');
    console.log('  5. Copy your connection string and paste it into server/.env');
    process.exit(1);
  }

  const masked = uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
  console.log(`Connecting to: ${masked}...\n`);

  try {
    const start = Date.now();
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    const latency = Date.now() - start;

    console.log('✅ Connection Successful! 🚀');
    console.log(`- Response Latency: ${latency}ms`);
    console.log(`- Database Name: ${mongoose.connection.name}`);
    console.log(`- Host: ${mongoose.connection.host}`);
    console.log(`- Ready State: ${mongoose.connection.readyState} (Connected)`);

    // Verify Read/Write permissions
    console.log('\nVerifying Cloud Read & Write permissions...');
    const testCollection = mongoose.connection.collection('_atlas_diagnostic_test');
    const testDoc = { timestamp: new Date(), app: 'Team Space', test: true };
    const insertRes = await testCollection.insertOne(testDoc);
    console.log(`- Inserted test document ID: ${insertRes.insertedId}`);

    const foundDoc = await testCollection.findOne({ _id: insertRes.insertedId });
    console.log(`- Retrieved test document: app="${foundDoc.app}"`);

    await testCollection.deleteOne({ _id: insertRes.insertedId });
    console.log('- Cleaned up test document. Read/Write confirmed!');

    console.log('\n🎉 Your MongoDB Atlas cluster is 100% Cloud Ready!');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('\n❌ MongoDB Atlas Connection Failed:');
    console.error(err.message);
    console.log('\n🔧 Troubleshooting Checklist:');
    console.log('  1. Network Access (IP Whitelist): In Atlas, go to "Network Access" and ensure 0.0.0.0/0 is whitelisted.');
    console.log('  2. Credentials: Check if username and password in the connection string are correct.');
    console.log('  3. Special characters in password: URL-encode characters like @, :, /, # (e.g. use %40 for @).');
    console.log('  4. Database name: Ensure the URI includes the database name (e.g. ...mongodb.net/teamspace?retryWrites=true).');
    process.exit(1);
  }
};

testAtlasConnection();
