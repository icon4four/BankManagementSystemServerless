import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.ACCOUNTS_TABLE = "accounts";

describe("Get Account By ID Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        pathParameters: {
            accountId: "2001",
        },
    } as any;

    it("should retrieve the account successfully", async function () {
        const account = {
            accountId: 2001,
            customerId: 1001,
            accountNumber: "SB000000001",
            accountType: "SAVINGS",
            balance: 5000,
        };

        const getAccount = sandbox.stub().resolves({ Item: account });

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccountById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: getAccount,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal("account retrieved successfully");
        expect(responseBody.data.account).to.deep.equal(account);

        expect(getAccount.calledOnceWith("accounts", "accountId", 2001))
            .to.equal(true);
    });

    it("should return 404 when the account does not exist", async function () {
        const getAccount = sandbox.stub().resolves({});

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccountById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: getAccount,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(404);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("account not found");

        expect(getAccount.calledOnceWith("accounts", "accountId", 2001))
            .to.equal(true);
    });

    it("should return 500 when account lookup fails", async function () {
        const getAccount = sandbox
            .stub()
            .rejects(new Error("Account lookup failed"));

        const { handler } = await esmock(
            "../../src/lambda/accounts/GetAccountById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: getAccount,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account lookup failed");

        expect(getAccount.calledOnceWith("accounts", "accountId", 2001))
            .to.equal(true);
    });
});