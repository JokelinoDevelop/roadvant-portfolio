# Roadvant

Roadvant helps freight brokers answer two questions about a load. Who is taking it, and will it arrive on time?

Dispatchers plan multi-stop deliveries, assign drivers and investigate delays on a web map. Drivers use the mobile app to accept requests, share location during a trip and capture proof of delivery. Customers can follow progress through a tracking link.

<table>
  <tr>
    <td width="76%"><img src="apps/marketing/src/assets/screens/dispatch-board-main.png" alt="Dispatcher reviewing the load list, exceptions and fleet map"><br><strong>Broker dispatch board</strong></td>
    <td><img src="apps/marketing/src/assets/screens/driver-next-stop.png" alt="Driver reviewing the next stop in Joliet and confirming arrival"><br><strong>Driver’s next stop</strong></td>
  </tr>
</table>

The screenshots show the broker and driver workflows with demo data.

## Follow a load through the code

1. **Dispatch.** The [web workflow tests](apps/web/src/features/deliveries/dispatch/dispatch-driver-popover.test.tsx) show how a dispatcher picks a driver. The [API service](apps/api/src/deliveries/driver-requests/broker-driver-requests.service.ts) decides whether to assign the load directly or send an invitation.
2. **Delivery.** The [transactional outbox](apps/api/src/core/outbox/outbox-writer.service.ts) records work alongside the business change. If dispatch rolls back, the invitation never reaches the worker.
3. **Tracking.** The [mobile sync loop](apps/mobile/src/features/driver/tracking/tracking-sync.ts) handles intermittent connectivity. Its [tests](apps/mobile/src/features/driver/tracking/tracking-sync.test.ts) cover retries and account changes.

See the [architecture diagrams and design decisions](docs/engineering/architecture.md) or browse the [feature guide](docs/FEATURES.md).

## Evaluate locally

Roadvant is a portfolio project with no hosted demo. Follow the [setup guide](CONTRIBUTING.md) for Node 24, pnpm, Docker and local credentials. The [API](apps/api/README.md), [broker app](apps/web/README.md), [driver app](apps/mobile/README.md) and [marketing site](apps/marketing/README.md) each have a short guide.

For a first pass without starting the development stack, run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm check-types
pnpm test
```

The [engineering conventions](docs/engineering/conventions.md) cover testing, error handling and data access. See the [portfolio evaluation license](LICENSE) for permitted use and [security policy](SECURITY.md) for private reporting.
