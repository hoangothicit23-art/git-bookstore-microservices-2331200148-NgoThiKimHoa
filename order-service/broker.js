import amqplib from 'amqplib';

let channel = null;

export async function connectToBroker() {
    try {
        const url =
            process.env.RABBITMQ_URL || 'amqp://message-broker:5672';

        const conn = await amqplib.connect(url);
        channel = await conn.createChannel();

        await channel.assertExchange('order-events', 'direct', {
            durable: true
        });

        console.log('Connected to RabbitMQ');
    } catch (err) {
        console.error('RabbitMQ connection error:', err.message);
        setTimeout(connectToBroker, 5000);
    }
}

export async function publishMessage(routingKey, message) {
    if (!channel) {
        console.warn('RabbitMQ channel not ready; dropping message');
        return;
    }

    channel.publish(
        'order-events',
        routingKey,
        Buffer.from(
            typeof message === 'string'
                ? message
                : JSON.stringify(message)
        ),
        {
            persistent: true
        }
    );

    console.log(
        `Published event to order-events [${routingKey}]:`,
        message
    );
}

export default {
    connectToBroker,
    publishMessage
};