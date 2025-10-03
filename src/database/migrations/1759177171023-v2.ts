import { MigrationInterface, QueryRunner } from "typeorm";

export class V21759177171023 implements MigrationInterface {
    name = 'V21759177171023'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "sessions" ("pkId" BIGSERIAL NOT NULL, "sessionId" character varying(255) NOT NULL, "id" character varying(255) NOT NULL, "data" text NOT NULL, CONSTRAINT "unique_id_per_session_id_session" UNIQUE ("sessionId", "id"), CONSTRAINT "PK_4b46ada804265c168e3889a04c7" PRIMARY KEY ("pkId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ba57f8421edf5e5c4e99b83381" ON "sessions" ("sessionId") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_ba57f8421edf5e5c4e99b83381"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
    }

}
