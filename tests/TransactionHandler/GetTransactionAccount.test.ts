import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.TRANSACTIONS_TABLE = "transactions";

describe("Get Transaction By Account Lambda", function () {
    let sandbox: sinon.SinonSandbox;
    let GSItableValuesStub: sinon.SinonStub;
    let handler: (event: any) => Promise<any>;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        GSItableValuesStub = sandbox.stub().resolves({
            Items: [{ transactionId: 1, accountId: 1001 }],
        });

        const module = await esmock(
            "../../src/lambda/transactions/GetTransactionByAccount.js",
            {
                "../../src/services/dynamodbService.js": {
                    GSItableValues: GSItableValuesStub,
                },
            },
        );

        handler = module.handler;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should retrieve transactions for the requested account", async function () {
        const result = await handler({
            pathParameters: { accountId: "1001" },
        });

        expect(result.statusCode).to.equal(200);
        expect(GSItableValuesStub.calledOnceWithExactly(
            "transactions",
            "AccountIdIndex",
            "accountId",
            1001,
        )).to.equal(true);
        expect(JSON.parse(result.body).data).to.deep.equal([
            { transactionId: 1, accountId: 1001 },
        ]);
    });

    it("should return an empty transaction list when no items are found", async function () {
        GSItableValuesStub.resolves({ Items: [] });

        const result = await handler({
            pathParameters: { accountId: "1001" },
        });

        expect(result.statusCode).to.equal(200);
        expect(JSON.parse(result.body).data).to.deep.equal([]);
    });

    it("should return 500 when the database operation fails", async function () {
        GSItableValuesStub.rejects(new Error("Database error"));

        const result = await handler({
            pathParameters: { accountId: "1001" },
        });

        expect(result.statusCode).to.equal(500);
        expect(JSON.parse(result.body).message).to.equal("Database error");
    });
});