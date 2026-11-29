import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.TRANSACTIONS_TABLE = "transactions";
process.env.CUSTOMERS_TABLE = "customers";

describe("Get Transactions Lambda", function () {
    let sandbox: sinon.SinonSandbox;
    let groupNameStub: sinon.SinonStub;
    let GSItableValuesStub: sinon.SinonStub;
    let tableValueStub: sinon.SinonStub;
    let handler: (event: any) => Promise<any>;

    const event = (sub = "cognito-sub-1") => ({
        requestContext: {
            authorizer: {
                claims: {
                    sub,
                },
            },
        },
    });

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        groupNameStub = sandbox.stub().returns(["CUSTOMER"]);
        GSItableValuesStub = sandbox.stub().resolves({
            Items: [{ customerId: 101 }],
        });
        tableValueStub = sandbox.stub().resolves({
            Items: [{ transactionId: 1 }],
        });

        const module = await esmock(
            "../../src/lambda/transactions/GetTransactions.js",
            {
                "../../src/utils/groupNameUtil.js": {
                    groupName: groupNameStub,
                },
                "../../src/services/dynamodbService.js": {
                    GSItableValues: GSItableValuesStub,
                    tableValue: tableValueStub,
                },
            },
        );

        handler = module.handler;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should retrieve transactions for the authenticated customer", async function () {
        const result = await handler(event());

        expect(result.statusCode).to.equal(200);
        expect(GSItableValuesStub.calledOnceWithExactly(
            "customers",
            "CognitoSubIndex",
            "cognitoSub",
            "cognito-sub-1",
        )).to.equal(true);
        expect(tableValueStub.calledOnceWithExactly(
            "transactions",
            "customerId = :customerId",
            { ":customerId": 101 },
        )).to.equal(true);
    });

    it("should return 404 when the customer is not found", async function () {
        GSItableValuesStub.resolves({ Items: [] });

        const result = await handler(event());

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).message).to.equal("Customer not found");
        expect(tableValueStub.called).to.equal(false);
    });

    it("should return 404 when the customer has no transactions", async function () {
        tableValueStub.resolves({ Items: [] });

        const result = await handler(event());

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).message).to.equal(
            "No transactions found for this customer",
        );
    });

    it("should retrieve all transactions for a non-customer group", async function () {
        groupNameStub.returns(["ADMIN"]);

        const result = await handler(event());

        expect(result.statusCode).to.equal(200);
        expect(tableValueStub.calledOnceWithExactly("transactions")).to.equal(true);
        expect(GSItableValuesStub.called).to.equal(false);
    });

    it("should return 404 when no transactions exist for a non-customer group", async function () {
        groupNameStub.returns(["ADMIN"]);
        tableValueStub.resolves({ Items: [] });

        const result = await handler(event());

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).message).to.equal(
            "No transactions found for this customer",
        );
    });

    it("should return 500 when a database operation fails", async function () {
        tableValueStub.rejects(new Error("Database error"));

        const result = await handler(event());

        expect(result.statusCode).to.equal(500);
        expect(JSON.parse(result.body).message).to.equal("Database error");
    });
});