import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.TRANSACTIONS_TABLE = "transactions";

describe("Get Transaction By ID Lambda", function () {
    let sandbox: sinon.SinonSandbox;
    let getTableValueStub: sinon.SinonStub;
    let handler: (event: any) => Promise<any>;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        getTableValueStub = sandbox.stub().resolves({
            Item: {
                transactionId: 100000001,
                accountId: 1001,
                amount: 1000,
            },
        });

        const module = await esmock(
            "../../src/lambda/transactions/GetTransactionById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: getTableValueStub,
                },
            },
        );

        handler = module.handler;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should retrieve the transaction by ID", async function () {
        const result = await handler({
            pathParameters: { transactionId: "100000001" },
        });

        expect(result.statusCode).to.equal(200);
        expect(getTableValueStub.calledOnceWithExactly(
            "transactions",
            "transactionId",
            100000001,
        )).to.equal(true);

        expect(JSON.parse(result.body).data).to.deep.equal({
            transactionId: 100000001,
            accountId: 1001,
            amount: 1000,
        });
    });

    it("should return undefined data when the transaction is not found", async function () {
        getTableValueStub.resolves({});

        const result = await handler({
            pathParameters: { transactionId: "100000001" },
        });

        expect(result.statusCode).to.equal(200);
        expect(JSON.parse(result.body).data).to.equal(undefined);
    });

    it("should return 500 when the database operation fails", async function () {
        getTableValueStub.rejects(new Error("Database error"));

        const result = await handler({
            pathParameters: { transactionId: "100000001" },
        });

        expect(result.statusCode).to.equal(500);
        expect(JSON.parse(result.body).message).to.equal("Database error");
    });
});