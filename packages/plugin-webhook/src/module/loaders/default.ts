import { createModuleOrm, createRepository, dmlToEntitySchema } from "@meridianjs/framework-utils"
import type { LoaderOptions } from "@meridianjs/types"
import { WebhookEvent } from "../models/webhook-event.js"

const WebhookEventSchema = dmlToEntitySchema(WebhookEvent)

export default async function defaultLoader({ container }: LoaderOptions): Promise<void> {
  const config = container.resolve("config") as any
  const orm = await createModuleOrm(
    [WebhookEventSchema],
    config.projectConfig.databaseUrl
  )
  container.register({
    // Pass the ORM (not a fork): the repository then uses each request's own EntityManager
    webhookEventRepository: createRepository(orm, "webhook_event"),
    webhookEventOrm: orm,
  })
}
