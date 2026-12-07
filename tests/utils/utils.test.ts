
import { describe, it } from "mocha";
import { expect } from "chai";
import { role, groupName, Ids, prefixIds } from "../../src/utils/utils.js";

describe("utils", function () {

    describe("role", function () {
        it("should return true when the item exists and groups include ADMIN", function () {
            expect(role({ customerId: 1001 }, "ADMIN")).to.equal(true);
        });

        it("should return true when the item exists and groups include CUSTOMER", function () {
            expect(role({ customerId: 1001 }, "CUSTOMER")).to.equal(true);
        });

        it("should return true when groups include both ADMIN and CUSTOMER", function () {
            expect(role({ customerId: 1001 }, "ADMIN,CUSTOMER")).to.equal(true);
        });

        it("should return false when the item is missing", function () {
            expect(role(null, "ADMIN")).to.equal(false);
        });

        it("should return false when groups include neither ADMIN nor CUSTOMER", function () {
            expect(role({ customerId: 1001 }, "GUEST")).to.equal(false);
        });

        it("should return false when groups are empty", function () {
            expect(role({ customerId: 1001 }, "")).to.equal(false);
        });
    });

    describe("groupName", function () {
        it("should return groups from an array claim", function () {
            expect(groupName({ "cognito:groups": ["ADMIN", "CUSTOMER"] }))
                .to.deep.equal(["ADMIN", "CUSTOMER"]);
        });

        it("should split a comma-separated string claim", function () {
            expect(groupName({ "cognito:groups": "ADMIN,CUSTOMER" }))
                .to.deep.equal(["ADMIN", "CUSTOMER"]);
        });

        it("should return a single group from a comma-separated string", function () {
            expect(groupName({ "cognito:groups": "ADMIN" }))
                .to.deep.equal(["ADMIN"]);
        });

        it("should parse a JSON array string claim", function () {
            expect(groupName({ "cognito:groups": '["ADMIN","CUSTOMER"]' }))
                .to.deep.equal(["ADMIN", "CUSTOMER"]);
        });

        it("should throw an error when a JSON-like group string is invalid", function () {
            expect(() => groupName({ "cognito:groups": '["ADMIN"' }))
                .to.throw();
        });

        it("should return an empty array when the groups claim is missing", function () {
            expect(groupName({})).to.deep.equal([]);
        });

        it("should return an empty array when claims are undefined", function () {
            expect(groupName(undefined)).to.deep.equal([]);
        });

        it("should return an empty array when the groups claim is not a string or array", function () {
            expect(groupName({ "cognito:groups": 123 })).to.deep.equal([]);
        });

        it("should return an empty array when the groups claim is null", function () {
            expect(groupName({ "cognito:groups": null })).to.deep.equal([]);
        });
    });

    describe("Ids", function () {
        it("should return the next ID after the highest existing ID", async function () {
            const items = [
                { customerId: 1001 },
                { customerId: 1003 },
                { customerId: 1002 }
            ];

            expect(await Ids(items, "customerId", 999)).to.equal(1004);
        });

        it("should use the start value when the items array is empty", async function () {
            expect(await Ids([], "customerId", 999)).to.equal(1000);
        });

        it("should use the start value when all IDs are invalid", async function () {
            const items = [
                { customerId: "invalid" },
                { customerId: undefined },
                { customerId: null }
            ];

            expect(await Ids(items, "customerId", 999)).to.equal(1000);
        });

        it("should use the start value when existing IDs are lower", async function () {
            const items = [
                { accountId: 10 },
                { accountId: 20 }
            ];

            expect(await Ids(items, "accountId", 999)).to.equal(1000);
        });

        it("should ignore items where the requested field is missing", async function () {
            const items = [
                { customerId: 1001 },
                { otherId: 1005 },
                { customerId: 1003 }
            ];

            expect(await Ids(items, "customerId", 999)).to.equal(1004);
        });

        it("should convert numeric string IDs to numbers", async function () {
            const items = [
                { customerId: "1001" },
                { customerId: "1005" }
            ];

            expect(await Ids(items, "customerId", 999)).to.equal(1006);
        });
    });

    describe("prefixIds", function () {
        it("should return the prefix with the next ID after the highest existing ID", async function () {
            const items = [
                { accountNumber: "SB1001" },
                { accountNumber: "SB1003" },
                { accountNumber: "SB1002" }
            ];

            expect(await prefixIds(items, "accountNumber", "SB", 999))
                .to.equal("SB1004");
        });

        it("should use the start value when the items array is empty", async function () {
            expect(await prefixIds([], "accountNumber", "SB", 999))
                .to.equal("SB1000");
        });

        it("should use the start value when all prefixed IDs are invalid", async function () {
            const items = [
                { accountNumber: "invalid" },
                { accountNumber: undefined },
                { accountNumber: null }
            ];

            expect(await prefixIds(items, "accountNumber", "SB", 999))
                .to.equal("SB1000");
        });

        it("should use the start value when existing IDs are lower", async function () {
            const items = [
                { accountNumber: "SB10" },
                { accountNumber: "SB20" }
            ];

            expect(await prefixIds(items, "accountNumber", "SB", 999))
                .to.equal("SB1000");
        });

        it("should handle numeric suffixes with different prefixes", async function () {
            const items = [
                { accountNumber: "XX1001" },
                { accountNumber: "AB1005" }
            ];

            expect(await prefixIds(items, "accountNumber", "SB", 999))
                .to.equal("SB1006");
        });

        it("should ignore items where the requested field is missing", async function () {
            const items = [
                { accountNumber: "SB1001" },
                { otherField: "SB1005" }
            ];

            expect(await prefixIds(items, "accountNumber", "SB", 999))
                .to.equal("SB1002");
        });
    });
});


// import { describe, it } from "mocha";
// import { expect } from "chai";
// import { role, groupName, Ids, prefixIds } from "../../src/utils/utils.js";

// describe("utils", function () {
//     describe("role", function () {
//         it("should return true when the item exists and groups include ADMIN", function () {
//             expect(role({ customerId: 1001 }, "ADMIN")).to.equal(true);
//         });

//         it("should return true when the item exists and groups include CUSTOMER", function () {
//             expect(role({ customerId: 1001 }, "CUSTOMER")).to.equal(true);
//         });

//         it("should return false when the item is missing", function () {
//             expect(role(null, "ADMIN")).to.equal(false);
//         });

//         it("should return false when groups include neither ADMIN nor CUSTOMER", function () {
//             expect(role({ customerId: 1001 }, "GUEST")).to.equal(false);
//         });

//         it("should return false when groups are empty", function () {
//             expect(role({ customerId: 1001 }, "")).to.equal(false);
//         });
//     });

//     describe("groupName", function () {
//         it("should return groups from an array claim", function () {
//             expect(groupName({ "cognito:groups": ["ADMIN", "CUSTOMER"] }))
//                 .to.deep.equal(["ADMIN", "CUSTOMER"]);
//         });

//         it("should split a comma-separated string claim", function () {
//             expect(groupName({ "cognito:groups": "ADMIN,CUSTOMER" }))
//                 .to.deep.equal(["ADMIN", "CUSTOMER"]);
//         });

//         it("should parse a JSON array string claim", function () {
//             expect(groupName({ "cognito:groups": '["ADMIN","CUSTOMER"]' }))
//                 .to.deep.equal(["ADMIN", "CUSTOMER"]);
//         });

//         it("should return an empty array when the groups claim is missing", function () {
//             expect(groupName({})).to.deep.equal([]);
//         });

//         it("should return an empty array when claims are undefined", function () {
//             expect(groupName(undefined)).to.deep.equal([]);
//         });

//         it("should return an empty array when the groups claim is not a string or array", function () {
//             expect(groupName({ "cognito:groups": 123 })).to.deep.equal([]);
//         });
//     });

//     describe("Ids", function () {
//         it("should return the next ID after the highest existing ID", async function () {
//             const items = [
//                 { customerId: 1001 },
//                 { customerId: 1003 },
//                 { customerId: 1002 }
//             ];

//             expect(await Ids(items, "customerId", 999)).to.equal(1004);
//         });

//         it("should use the start value when the items array is empty", async function () {
//             expect(await Ids([], "customerId", 999)).to.equal(1000);
//         });

//         it("should use the start value when all IDs are invalid", async function () {
//             const items = [
//                 { customerId: "invalid" },
//                 { customerId: undefined },
//                 { customerId: null }
//             ];

//             expect(await Ids(items, "customerId", 999)).to.equal(1000);
//         });

//         it("should use the start value when existing IDs are lower", async function () {
//             const items = [
//                 { accountId: 10 },
//                 { accountId: 20 }
//             ];

//             expect(await Ids(items, "accountId", 999)).to.equal(1000);
//         });
//     });

//     describe("prefixIds", function () {
//         it("should return the prefix with the next ID after the highest existing ID", async function () {
//             const items = [
//                 { accountNumber: "SB1001" },
//                 { accountNumber: "SB1003" },
//                 { accountNumber: "SB1002" }
//             ];

//             expect(await prefixIds(items, "accountNumber", "SB", 999))
//                 .to.equal("SB1004");
//         });

//         it("should use the start value when the items array is empty", async function () {
//             expect(await prefixIds([], "accountNumber", "SB", 999))
//                 .to.equal("SB1000");
//         });

//         it("should use the start value when all prefixed IDs are invalid", async function () {
//             const items = [
//                 { accountNumber: "invalid" },
//                 { accountNumber: undefined },
//                 { accountNumber: null }
//             ];

//             expect(await prefixIds(items, "accountNumber", "SB", 999))
//                 .to.equal("SB1000");
//         });

//         it("should use the start value when existing IDs are lower", async function () {
//             const items = [
//                 { accountNumber: "SB10" },
//                 { accountNumber: "SB20" }
//             ];

//             expect(await prefixIds(items, "accountNumber", "SB", 999))
//                 .to.equal("SB1000");
//         });
//     });
// });