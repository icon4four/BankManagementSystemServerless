import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.CUSTOMERS_TABLE = "customers";
process.env.ACCOUNTS_TABLE = "accounts";

describe("Get Customer By ID Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    const event = {
        pathParameters: {
            customerId: "1001",
        },
    } as any;

    it("should retrieve the customer and their accounts successfully", async function () {
        const customer = {
            customerId: 1001,
            firstName: "Asha",
            lastName: "Ravi",
        };

        const accounts = [
            { accountId: 2001, customerId: 1001, balance: 5000 },
            { accountId: 2002, customerId: 1001, balance: 2500 },
        ];

        const getTableValue = sandbox.stub().resolves({
            Item: customer,
        });

        const GSItableValues = sandbox.stub().resolves({
            Items: accounts,
        });

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomerById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.message).to.equal(
            "Customer retrieved successfully.",
        );
        expect(responseBody.data.customer).to.deep.equal(customer);
        expect(responseBody.data.accounts).to.deep.equal(accounts);

        expect(
            getTableValue.calledOnceWith("customers", "customerId", 1001),
        ).to.equal(true);

        expect(
            GSItableValues.calledOnceWith(
                "accounts",
                "CustomerIdIndex",
                "customerId",
                1001,
            ),
        ).to.equal(true);
    });

    it("should return 404 when the customer does not exist", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: undefined,
        });

        const GSItableValues = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomerById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(404);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("There are no customer.");

        expect(getTableValue.calledOnce).to.equal(true);
        expect(GSItableValues.called).to.equal(false);
    });

    it("should return an empty accounts array when no accounts are found", async function () {
        const customer = {
            customerId: 1001,
            firstName: "Asha",
            lastName: "Ravi",
        };

        const getTableValue = sandbox.stub().resolves({
            Item: customer,
        });

        const GSItableValues = sandbox.stub().resolves({});

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomerById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(200);
        expect(responseBody.success).to.equal(true);
        expect(responseBody.data.customer).to.deep.equal(customer);
        expect(responseBody.data.accounts).to.deep.equal([]);
    });

    it("should return 500 when the customer lookup fails", async function () {
        const getTableValue = sandbox
            .stub()
            .rejects(new Error("Customer lookup failed"));

        const GSItableValues = sandbox.stub();

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomerById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Customer lookup failed");

        expect(GSItableValues.called).to.equal(false);
    });

    it("should return 500 when the account lookup fails", async function () {
        const getTableValue = sandbox.stub().resolves({
            Item: { customerId: 1001 },
        });

        const GSItableValues = sandbox
            .stub()
            .rejects(new Error("Account lookup failed"));

        const { handler } = await esmock(
            "../../src/lambda/customers/getCustomerById.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue,
                    GSItableValues,
                },
            },
        );

        const result = await handler(event);
        const responseBody = JSON.parse(result.body);

        expect(result.statusCode).to.equal(500);
        expect(responseBody.success).to.equal(false);
        expect(responseBody.message).to.equal("Account lookup failed");

        expect(getTableValue.calledOnce).to.equal(true);
        expect(GSItableValues.calledOnce).to.equal(true);
    });
});